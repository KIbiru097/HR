:- use_module(library(http/json)).
:- use_module(library(readutil)).

main :-
    read_string(user_input, _, Input),
    atom_json_dict(Input, Request, [value_string_as(string), true(true), false(false), null(null)]),
    get_dict(applicant, Request, Applicant),
    get_dict(vacancy, Request, Vacancy),
    evaluate(Applicant, Vacancy, Result),
    json_write_dict(current_output, Result, [width(0), true(true), false(false), null(null)]),
    nl.

evaluate(A, V, Result) :-
    get_dict(requirements, V, Requirements),
    get_dict(weights, V, ConfiguredWeights),
    criterion_result(education, A, V, Requirements, Education),
    criterion_result(experience, A, V, Requirements, Experience),
    criterion_result(skills, A, V, Requirements, Skills),
    criterion_result(certifications, A, V, Requirements, Certifications),
    Criteria = [Education, Experience, Skills, Certifications],
    normalized_score(Criteria, ConfiguredWeights, Score, ScoreBreakdown, RuleTrace),
    requirement_details(A, V, Requirements, Details),
    mandatory_status(Details, MandatoryStatus),
    explanation(Score, MandatoryStatus, Details, RuleTrace, Explanation),
    Result = _{
        overall_score:Score,
        criterion_scores:ScoreBreakdown,
        configured_weights:ConfiguredWeights,
        requirement_details:Details,
        rule_trace:RuleTrace,
        mandatory_requirements_status:MandatoryStatus,
        explanation:Explanation,
        human_review_required:true
    }.

criterion_result(education, A, V, _, result(education, Applicable, Score, Status, Rule, Summary)) :-
    ( get_dict(required_education, V, Required) -> true ; Required = null ),
    ( (Required == null ; Required == "") ->
        Applicable = false, Score = 0, Status = not_applicable,
        Rule = education_not_required,
        Summary = "No minimum education threshold configured."
    ; education_eval(A, V, Status, Rule, Summary),
      status_points(Status, Score),
      Applicable = true
    ).

criterion_result(experience, A, V, _, result(experience, Applicable, Score, Status, Rule, Summary)) :-
    get_dict(minimum_experience, V, Required),
    ( Required =< 0 ->
        Applicable = false, Score = 0, Status = not_applicable,
        Rule = experience_not_required,
        Summary = "No minimum experience requirement configured."
    ; experience_eval(A, Required, Status, Rule, Summary),
      status_points(Status, Score),
      Applicable = true
    ).

criterion_result(skills, A, _, Requirements, result(skills, Applicable, Score, Status, Rule, Summary)) :-
    include(category_is(skill), Requirements, Items),
    category_score(A, skills, Items, Applicable, Score, Status, Rule, Summary).

criterion_result(certifications, A, _, Requirements, result(certifications, Applicable, Score, Status, Rule, Summary)) :-
    include(category_is(certification), Requirements, Items),
    category_score(A, certifications, Items, Applicable, Score, Status, Rule, Summary).

category_is(skill, Item) :- get_dict(category, Item, skill), !.
category_is(skill, Item) :- get_dict(category, Item, "skill").
category_is(certification, Item) :- get_dict(category, Item, certification), !.
category_is(certification, Item) :- get_dict(category, Item, "certification").

category_score(_, Key, [], false, 0, not_applicable, no_category_requirements, Summary) :-
    format(string(Summary), 'No ~w requirements configured.', [Key]).
category_score(A, Key, Items, true, Score, Status, weighted_requirement_ratio, Summary) :-
    Items \= [],
    length(Items, Count),
    findall(Weight, (member(Item, Items), requirement_weight(Item, Weight)), AllWeights),
    findall(Weight, (member(Item, Items), item_satisfied(A, Key, Item), requirement_weight(Item, Weight)), MatchedWeights),
    sum_list(AllWeights, TotalWeight),
    sum_list(MatchedWeights, MatchedWeight),
    ( TotalWeight =:= 0 -> Score = 0 ; Score is 100 * MatchedWeight / TotalWeight ),
    maplist(requirement_detail(A, Key), Items, ItemDetails),
    ( \+ (member(D, ItemDetails), get_dict(status, D, ItemStatus), ItemStatus \= matched) -> Status = matched
    ; TotalWeight > 0, MatchedWeight >= TotalWeight -> Status = matched
    ; member(D, ItemDetails), get_dict(status, D, unverified) -> Status = unverified
    ; MatchedWeight > 0 -> Status = partial
    ; Status = missing
    ),
    format(string(Summary), 'Matched ~2f/~2f weight across ~w ~w requirement(s).', [MatchedWeight, TotalWeight, Count, Key]).

requirement_weight(Item, Weight) :- ( get_dict(weight, Item, Weight) -> true ; Weight = 1 ).

item_satisfied(A, Key, Item) :-
    get_dict(value, Item, Value),
    get_dict(Key, A, Evidence),
    member(Entry, Evidence),
    get_dict(name, Entry, Name),
    same_text(Name, Value),
    ( get_dict(verified_only, Item, VO) -> VerifiedOnly = VO ; VerifiedOnly = false ),
    ( VerifiedOnly == false -> true ; get_dict(verified, Entry, true) ).

education_eval(A, V, Status, Rule, Summary) :-
    ( get_dict(qualifications, A, Qualifications), Qualifications \= [] ->
        education_record_status(A, V, Qualifications, Status, Rule, Summary)
    ; legacy_education_status(A, V, Status, Rule, Summary)
    ).

education_record_status(A, V, Qualifications, Status, Rule, Summary) :-
    get_dict(required_education, V, RequiredLevel),
    ( get_dict(education_field, V, ReqField0) -> ReqField = ReqField0 ; ReqField = null ),
    get_dict(profile_verified, A, ProfileVerified),
    findall(Verified,
        ( member(Q, Qualifications), get_dict(level, Q, Level),
          education_rank(Level, ApplicantRank), education_rank(RequiredLevel, RequiredRank), ApplicantRank >= RequiredRank,
          get_dict(field, Q, Field), field_compatible(Field, ReqField), get_dict(verified, Q, Verified) ),
        Matches),
    ( member(true, Matches) ->
        Status = matched, Rule = education_matched_verified_record,
        format(string(Summary), 'Verified qualification record meets ~w requirement.', [RequiredLevel])
    ; Matches \= [] ->
        Status = unverified, Rule = education_unverified_record,
        format(string(Summary), 'Matching qualification record exists for ~w but awaits HR verification.', [RequiredLevel])
    ; ProfileVerified == true ->
        Status = missing, Rule = education_missing_record,
        format(string(Summary), 'Verified profile lacks a qualification meeting ~w threshold/field.', [RequiredLevel])
    ; Status = unverified, Rule = education_unverified_profile,
      format(string(Summary), 'No matching qualification found; profile is unverified for ~w.', [RequiredLevel])
    ).

legacy_education_status(A, V, Status, Rule, Summary) :-
    get_dict(education_level, A, ApplicantLevel),
    get_dict(required_education, V, RequiredLevel),
    ( get_dict(education_field, V, ReqField0) -> ReqField = ReqField0 ; ReqField = null ),
    ( get_dict(field_of_study, A, AppField0) -> AppField = AppField0 ; AppField = null ),
    get_dict(profile_verified, A, ProfileVerified),
    ( education_rank(ApplicantLevel, ApplicantRank), education_rank(RequiredLevel, RequiredRank), ApplicantRank >= RequiredRank,
      field_compatible(AppField, ReqField) ->
        ( ProfileVerified == true ->
            Status = matched, Rule = education_matched_legacy_profile,
            format(string(Summary), 'Verified profile education (~w) satisfies ~w requirement.', [ApplicantLevel, RequiredLevel])
        ; Status = unverified, Rule = education_unverified_legacy_profile,
          format(string(Summary), 'Stated education (~w) satisfies ~w but profile is unverified.', [ApplicantLevel, RequiredLevel])
        )
    ; ProfileVerified == true ->
        Status = missing, Rule = education_missing_legacy_profile,
        format(string(Summary), 'Verified profile education (~w) does not meet ~w requirement.', [ApplicantLevel, RequiredLevel])
    ; Status = unverified, Rule = education_unverified_profile,
      format(string(Summary), 'Education (~w) does not match ~w and profile is unverified.', [ApplicantLevel, RequiredLevel])
    ).

experience_eval(A, Min, Status, Rule, Summary) :-
    get_dict(experience_years, A, Years),
    get_dict(profile_verified, A, Verified),
    ( Years >= Min ->
        Status = matched, Rule = experience_meets_minimum,
        format(string(Summary), 'Verified experience ~2f yrs meets ~2f yrs minimum.', [Years, Min])
    ; get_dict(potential_experience_years, A, Potential), Potential >= Min ->
        Status = unverified, Rule = experience_unverified_records,
        format(string(Summary), 'Unverified experience records total ~2f yrs (minimum ~2f yrs); verified ~2f yrs.', [Potential, Min, Years])
    ; Verified == true ->
        Status = missing, Rule = experience_below_minimum,
        format(string(Summary), 'Verified experience ~2f yrs is below ~2f yrs minimum.', [Years, Min])
    ; Status = unverified, Rule = experience_unverified_profile,
      format(string(Summary), 'Experience (~2f verified yrs vs ~2f yrs minimum) awaits profile verification.', [Years, Min])
    ).

field_compatible(_, null) :- !.
field_compatible(_, "") :- !.
field_compatible(Applicant, Required) :-
    Applicant \= null,
    Applicant \= "",
    same_text(Applicant, Required).

education_rank("diploma", 1).
education_rank("bachelor", 2).
education_rank("master", 3).
education_rank("phd", 4).
education_rank(diploma, 1).
education_rank(bachelor, 2).
education_rank(master, 3).
education_rank(phd, 4).
education_rank("unknown", 0).
education_rank(unknown, 0).

status_points(matched, 100).
status_points(_, 0).

normalized_score(Criteria, Weights, Overall, Breakdown, RuleTrace) :-
    findall(Key-Weight-Value,
        ( member(result(Key, true, Value, _, _, _), Criteria), get_dict(Key, Weights, Weight) ),
        Applicable),
    sum_weights(Applicable, SumWeight),
    build_trace(Criteria, Weights, SumWeight, Parts, RuleTrace, RawTotal),
    ( SumWeight =< 0 ->
        Overall = 0, Breakdown = _{}
    ; Overall is round(RawTotal * 100) / 100,
      dict_pairs(Breakdown, scores, Parts)
    ).

sum_weights([], 0).
sum_weights([_-W-_|Rest], Total) :- sum_weights(Rest, R), Total is W + R.

build_trace([], _, _, [], [], 0).
build_trace([result(Key, Applicable, RawScore, Status, Rule, Summary)|Rest], Weights, SumWeight, PartsOut, [Trace|MoreTrace], RawTotal) :-
    ( get_dict(Key, Weights, ConfigW) -> true ; ConfigW = 0 ),
    RoundedRaw is round(RawScore * 100) / 100,
    ( Applicable == true, SumWeight > 0 ->
        NormW is round(ConfigW / SumWeight * 10000) / 100,
        RawPart is ConfigW * RawScore / SumWeight,
        Contrib is round(RawPart * 100) / 100,
        PartsOut = [Key-Contrib|MoreParts]
    ; NormW = 0,
      RawPart = 0,
      Contrib = 0,
      PartsOut = MoreParts
    ),
    Trace = _{
        criterion:Key,
        applicable:Applicable,
        status:Status,
        rule:Rule,
        configured_weight:ConfigW,
        normalized_weight:NormW,
        criterion_score:RoundedRaw,
        weighted_contribution:Contrib,
        evidence_summary:Summary
    },
    build_trace(Rest, Weights, SumWeight, MoreParts, MoreTrace, RestRaw),
    RawTotal is RawPart + RestRaw.

requirement_details(A, V, Requirements, Details) :-
    maplist(requirement_detail_entry(A), Requirements, RequirementDetails),
    ( ( get_dict(required_education, V, ReqEdu) -> ( ReqEdu == null ; ReqEdu == "" ) ; true ) ->
        EducationDetails = []
    ; education_eval(A, V, EducationStatus, EduRule, _),
      get_dict(required_education, V, Edu),
      EducationDetails = [_{category:education, value:Edu, mandatory:true, verified_only:true, status:EducationStatus, weight:1, rule:EduRule}]
    ),
    ( get_dict(minimum_experience, V, Min), Min > 0 ->
      experience_eval(A, Min, ExpStatus, ExpRule, _),
      ExperienceDetails = [_{category:experience, value:Min, mandatory:true, verified_only:true, status:ExpStatus, weight:1, rule:ExpRule}]
    ; ExperienceDetails = []
    ),
    append([EducationDetails, ExperienceDetails, RequirementDetails], Details).

requirement_detail(A, _, Item, Detail) :-
    requirement_detail_entry(A, Item, Detail).

requirement_detail_entry(A, Item, Detail) :-
    get_dict(category, Item, Category),
    get_dict(value, Item, Value),
    ( get_dict(mandatory, Item, M) -> Mandatory = M ; Mandatory = true ),
    ( get_dict(verified_only, Item, VO) -> VerifiedOnly = VO ; VerifiedOnly = false ),
    get_dict(profile_verified, A, ProfileVerified),
    applicant_evidence(A, Category, Value, Evidence),
    ( Evidence = some(true) ->
        Status = matched, Rule = matched_verified_evidence
    ; Evidence = some(false), VerifiedOnly == false ->
        Status = matched, Rule = matched_unverified_allowed
    ; Evidence = some(false), VerifiedOnly == true ->
        Status = unverified, Rule = unverified_evidence_requires_verification
    ; ProfileVerified == true ->
        Status = missing, Rule = confirmed_missing_evidence
    ; Status = unverified, Rule = profile_unverified_absent_evidence
    ),
    requirement_weight(Item, Weight),
    Detail = _{category:Category, value:Value, mandatory:Mandatory, verified_only:VerifiedOnly, status:Status, weight:Weight, rule:Rule}.

applicant_evidence(A, "skill", Value, Evidence) :- !, get_dict(skills, A, Items), evidence_lookup(Items, Value, Evidence).
applicant_evidence(A, "certification", Value, Evidence) :- !, get_dict(certifications, A, Items), evidence_lookup(Items, Value, Evidence).
applicant_evidence(A, skill, Value, Evidence) :- !, get_dict(skills, A, Items), evidence_lookup(Items, Value, Evidence).
applicant_evidence(A, certification, Value, Evidence) :- !, get_dict(certifications, A, Items), evidence_lookup(Items, Value, Evidence).
applicant_evidence(_, _, _, none).

evidence_lookup(Items, Value, some(Verified)) :-
    member(Entry, Items), get_dict(name, Entry, Name), same_text(Name, Value), get_dict(verified, Entry, Verified), !.
evidence_lookup(_, _, none).

mandatory_status(Details, Status) :-
    findall(S, (member(D, Details), get_dict(mandatory, D, true), get_dict(status, D, S)), States),
    ( member(missing, States) -> Status = unmet
    ; member(unverified, States) -> Status = review_required
    ; Status = matched
    ).

explanation(Score, Status, Details, RuleTrace, Explanation) :-
    findall(L, (member(D, Details), get_dict(status, D, matched), detail_label(D, L)), Matched),
    findall(L, (member(D, Details), get_dict(status, D, missing), detail_label(D, L)), Missing),
    findall(L, (member(D, Details), get_dict(status, D, unverified), detail_label(D, L)), Unverified),
    join_or_none(Matched, MatchedStr),
    join_or_none(Missing, MissingStr),
    join_or_none(Unverified, UnverifiedStr),
    maplist(trace_summary, RuleTrace, TraceParts),
    atomics_to_string(TraceParts, "; ", TraceStr),
    format(string(Explanation),
        'Matching score ~2f/100. Mandatory status: ~w. Matched: [~s]. Missing: [~s]. Unverified: [~s]. Criteria: ~s. Human review required.',
        [Score, Status, MatchedStr, MissingStr, UnverifiedStr, TraceStr]).

detail_label(D, Label) :-
    get_dict(category, D, Cat),
    get_dict(value, D, Val),
    format(string(Label), '~w:~w', [Cat, Val]).

join_or_none([], "none") :- !.
join_or_none(Items, Str) :- atomics_to_string(Items, ", ", Str).

trace_summary(T, Label) :-
    get_dict(criterion, T, Crit),
    get_dict(applicable, T, true), !,
    get_dict(criterion_score, T, Raw),
    get_dict(normalized_weight, T, NormW),
    get_dict(weighted_contribution, T, Contrib),
    format(string(Label), '~w ~1f/100 (weight ~1f% -> +~2f)', [Crit, Raw, NormW, Contrib]).
trace_summary(T, Label) :-
    get_dict(criterion, T, Crit),
    get_dict(configured_weight, T, ConfigW),
    format(string(Label), '~w not applicable (configured weight ~1f%)', [Crit, ConfigW]).

same_text(A, B) :-
    normalize_space(string(NA), A),
    normalize_space(string(NB), B),
    string_lower(NA, LA),
    string_lower(NB, LB),
    LA == LB.
