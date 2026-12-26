:- use_module(library(http/json)).
:- use_module(library(readutil)).

:- dynamic
    kb_applicant/5,
    kb_applicant_exp/2,
    kb_education/4,
    kb_experience/5,
    kb_skill/3,
    kb_certification/3,
    kb_project/4,
    kb_vacancy/4,
    kb_weight/3,
    kb_requirement/6.

main :-
    read_string(user_input, _, Input),
    atom_json_dict(Input, Request, [value_string_as(string), true(true), false(false), null(null)]),
    ( get_dict(applicants, Request, Applicants), get_dict(vacancy, Request, Vacancy) ->
        rank_candidates(Applicants, Vacancy, Result)
    ; get_dict(applicant, Request, Applicant),
      get_dict(vacancy, Request, Vacancy),
      evaluate(Applicant, Vacancy, Result)
    ),
    json_write_dict(current_output, Result, [width(0), true(true), false(false), null(null)]),
    nl.

evaluate(A, V, Result) :-
    clear_kb,
    setup_call_cleanup(
        assert_eval_facts(A, V, AppId, VacId),
        evaluate_kb(AppId, VacId, Result),
        clear_kb
    ).

rank_candidates(Applicants, V, Ranked) :-
    clear_kb,
    setup_call_cleanup(
        ( assert_vacancy_facts(V, VacId),
          maplist(assert_applicant_with_id, Applicants, AppIds)
        ),
        ( findall(NegScore-AppId-Entry,
              ( member(AppId, AppIds),
                evaluate_kb(AppId, VacId, Eval),
                get_dict(overall_score, Eval, Score),
                NegScore is -float(Score),
                Entry = _{applicant_id:AppId, evaluation:Eval}
              ),
              Pairs),
          sort(1, @=<, Pairs, Sorted),
          assign_ranks(Sorted, 1, Ranked)
        ),
        clear_kb
    ).

assert_applicant_with_id(A, AppId) :-
    assert_applicant_facts(A, AppId).

assign_ranks([], _, []).
assign_ranks([_-Entry|Rest], Rank, [RankedEntry|More]) :-
    put_dict(rank, Entry, Rank, RankedEntry),
    NextRank is Rank + 1,
    assign_ranks(Rest, NextRank, More).

clear_kb :-
    retractall(kb_applicant(_, _, _, _, _)),
    retractall(kb_applicant_exp(_, _)),
    retractall(kb_education(_, _, _, _)),
    retractall(kb_experience(_, _, _, _, _)),
    retractall(kb_skill(_, _, _)),
    retractall(kb_certification(_, _, _)),
    retractall(kb_project(_, _, _, _)),
    retractall(kb_vacancy(_, _, _, _)),
    retractall(kb_weight(_, _, _)),
    retractall(kb_requirement(_, _, _, _, _, _)).

assert_eval_facts(A, V, AppId, VacId) :-
    assert_applicant_facts(A, AppId),
    assert_vacancy_facts(V, VacId).

assert_applicant_facts(A, AppId) :-
    ( get_dict(id, A, AppId) -> true ; AppId = 1 ),
    ( get_dict(education_level, A, RawEduLevel) -> qualification_level(RawEduLevel, EduLevel) ; EduLevel = "unknown" ),
    ( get_dict(field_of_study, A, AppField) -> true ; AppField = null ),
    ( get_dict(experience_years, A, ExpYears) -> true ; ExpYears = 0 ),
    ( get_dict(potential_experience_years, A, PotYears) -> true ; PotYears = ExpYears ),
    ( get_dict(profile_verified, A, Verified) -> true ; Verified = false ),
    assertz(kb_applicant(AppId, EduLevel, AppField, ExpYears, Verified)),
    assertz(kb_applicant_exp(AppId, PotYears)),
    ( get_dict(qualifications, A, Quals) -> maplist(assert_education_fact(AppId), Quals) ; true ),
    ( get_dict(experiences, A, Exps) -> maplist(assert_experience_fact(AppId), Exps) ; true ),
    ( get_dict(skills, A, Skills) -> maplist(assert_skill_fact(AppId), Skills) ; true ),
    ( get_dict(certifications, A, Certs) -> maplist(assert_certification_fact(AppId), Certs) ; true ),
    ( get_dict(projects, A, Projects) -> maplist(assert_project_fact(AppId), Projects) ; true ).

assert_education_fact(AppId, Q) :-
    ( get_dict(qualification, Q, RawQual) ->
        qualification_level(RawQual, Level)
    ; get_dict(level, Q, RawLevel) ->
        qualification_level(RawLevel, Level)
    ; Level = "unknown"
    ),
    ( get_dict(field, Q, Field) -> true ; Field = null ),
    ( get_dict(verified, Q, Verified) -> true ; Verified = false ),
    assertz(kb_education(AppId, Level, Field, Verified)).

assert_experience_fact(AppId, E) :-
    ( get_dict(employer, E, Employer) -> true ; Employer = "" ),
    ( get_dict(job_title, E, JobTitle) -> true ; JobTitle = "" ),
    ( get_dict(relevant, E, Relevant) -> true ; Relevant = true ),
    ( get_dict(verified, E, Verified) -> true ; Verified = false ),
    assertz(kb_experience(AppId, Employer, JobTitle, Relevant, Verified)).

assert_skill_fact(AppId, S) :-
    get_dict(name, S, Name),
    ( get_dict(verified, S, Verified) -> true ; Verified = false ),
    assertz(kb_skill(AppId, Name, Verified)).

assert_certification_fact(AppId, C) :-
    get_dict(name, C, Name),
    ( get_dict(verified, C, Verified) -> true ; Verified = false ),
    assertz(kb_certification(AppId, Name, Verified)).

assert_project_fact(AppId, P) :-
    ( get_dict(title, P, Title) -> true ; Title = "" ),
    ( get_dict(technologies, P, Tech) -> true ; Tech = "" ),
    ( get_dict(verified, P, Verified) -> true ; Verified = false ),
    assertz(kb_project(AppId, Title, Tech, Verified)).

assert_vacancy_facts(V, VacId) :-
    ( get_dict(id, V, VacId) -> true ; VacId = 1 ),
    ( get_dict(required_education, V, ReqEdu0) ->
        ( (ReqEdu0 == null ; ReqEdu0 == "") -> ReqEdu = null ; qualification_level(ReqEdu0, ReqEdu) )
    ; ReqEdu = null
    ),
    ( get_dict(education_field, V, ReqField) -> true ; ReqField = null ),
    ( get_dict(minimum_experience, V, MinExp) -> true ; MinExp = 0 ),
    assertz(kb_vacancy(VacId, ReqEdu, ReqField, MinExp)),
    ( get_dict(weights, V, Weights) ->
        dict_pairs(Weights, _, WeightPairs),
        forall(member(Crit-W, WeightPairs), assertz(kb_weight(VacId, Crit, W)))
    ; true
    ),
    ( get_dict(requirements, V, Reqs) ->
        maplist(assert_requirement_fact(VacId), Reqs)
    ; true
    ).

assert_requirement_fact(VacId, Item) :-
    get_dict(category, Item, RawCat),
    normalize_category(RawCat, Cat),
    get_dict(value, Item, Value),
    ( get_dict(mandatory, Item, M) -> Mandatory = M ; Mandatory = true ),
    ( get_dict(verified_only, Item, VO) -> VerifiedOnly = VO ; VerifiedOnly = false ),
    ( get_dict(weight, Item, W) -> Weight = W ; Weight = 1 ),
    assertz(kb_requirement(VacId, Cat, Value, Mandatory, VerifiedOnly, Weight)).

normalize_category("skill", skill) :- !.
normalize_category(skill, skill) :- !.
normalize_category("certification", certification) :- !.
normalize_category(certification, certification) :- !.
normalize_category(Cat, Cat).

evaluate_kb(AppId, VacId, Result) :-
    criterion_result(education, AppId, VacId, Education),
    criterion_result(experience, AppId, VacId, Experience),
    criterion_result(skills, AppId, VacId, Skills),
    criterion_result(certifications, AppId, VacId, Certifications),
    Criteria = [Education, Experience, Skills, Certifications],
    configured_weights_dict(VacId, ConfiguredWeights),
    normalized_score(Criteria, ConfiguredWeights, Score, ScoreBreakdown, RuleTrace),
    requirement_details(AppId, VacId, Details),
    mandatory_status(Details, MandatoryStatus),
    explanation(AppId, Score, MandatoryStatus, Details, RuleTrace, Explanation),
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

configured_weights_dict(VacId, Dict) :-
    findall(Crit-W, kb_weight(VacId, Crit, W), Pairs),
    dict_pairs(Dict, weights, Pairs).

criterion_result(education, AppId, VacId, result(education, Applicable, Score, Status, Rule, Summary)) :-
    kb_vacancy(VacId, Required, _, _),
    ( (Required == null ; Required == "") ->
        Applicable = false, Score = 0, Status = not_applicable,
        Rule = education_not_required,
        Summary = "No minimum education threshold configured."
    ; education_eval(AppId, VacId, Status, Rule, Summary),
      status_points(Status, Score),
      Applicable = true
    ).

criterion_result(experience, AppId, VacId, result(experience, Applicable, Score, Status, Rule, Summary)) :-
    kb_vacancy(VacId, _, _, Required),
    ( Required =< 0 ->
        Applicable = false, Score = 0, Status = not_applicable,
        Rule = experience_not_required,
        Summary = "No minimum experience requirement configured."
    ; experience_eval(AppId, Required, Status, Rule, Summary),
      status_points(Status, Score),
      Applicable = true
    ).

criterion_result(skills, AppId, VacId, result(skills, Applicable, Score, Status, Rule, Summary)) :-
    category_score(AppId, VacId, skill, skills, Applicable, Score, Status, Rule, Summary).

criterion_result(certifications, AppId, VacId, result(certifications, Applicable, Score, Status, Rule, Summary)) :-
    category_score(AppId, VacId, certification, certifications, Applicable, Score, Status, Rule, Summary).

category_score(_, VacId, Cat, Key, false, 0, not_applicable, no_category_requirements, Summary) :-
    \+ kb_requirement(VacId, Cat, _, _, _, _), !,
    format(string(Summary), 'No ~w requirements configured.', [Key]).
category_score(AppId, VacId, Cat, Key, true, Score, Status, weighted_requirement_ratio, Summary) :-
    findall(Weight, kb_requirement(VacId, Cat, _, _, _, Weight), AllWeights),
    AllWeights \= [],
    length(AllWeights, Count),
    findall(Weight,
        ( kb_requirement(VacId, Cat, Value, _, VerifiedOnly, Weight),
          item_satisfied(AppId, Cat, Value, VerifiedOnly)
        ),
        MatchedWeights),
    sum_list(AllWeights, TotalWeight),
    sum_list(MatchedWeights, MatchedWeight),
    ( TotalWeight =:= 0 -> Score = 0 ; Score is 100 * MatchedWeight / TotalWeight ),
    findall(Detail,
        ( kb_requirement(VacId, Cat, Value, Mandatory, VerifiedOnly, Weight),
          requirement_detail_fact(AppId, Cat, Value, Mandatory, VerifiedOnly, Weight, Detail)
        ),
        ItemDetails),
    ( \+ (member(D, ItemDetails), get_dict(status, D, ItemStatus), ItemStatus \= matched) -> Status = matched
    ; TotalWeight > 0, MatchedWeight >= TotalWeight -> Status = matched
    ; member(D, ItemDetails), get_dict(status, D, unverified) -> Status = unverified
    ; MatchedWeight > 0 -> Status = partial
    ; Status = missing
    ),
    format(string(Summary), 'Matched ~2f/~2f weight across ~w ~w requirement(s).', [MatchedWeight, TotalWeight, Count, Key]).

item_satisfied(AppId, skill, Value, VerifiedOnly) :-
    kb_skill(AppId, Name, Verified),
    same_text(Name, Value),
    ( VerifiedOnly == false -> true ; Verified == true ).
item_satisfied(AppId, certification, Value, VerifiedOnly) :-
    kb_certification(AppId, Name, Verified),
    same_text(Name, Value),
    ( VerifiedOnly == false -> true ; Verified == true ).

education_eval(AppId, VacId, Status, Rule, Summary) :-
    ( kb_education(AppId, _, _, _) ->
        education_record_status(AppId, VacId, Status, Rule, Summary)
    ; legacy_education_status(AppId, VacId, Status, Rule, Summary)
    ).

education_record_status(AppId, VacId, Status, Rule, Summary) :-
    kb_vacancy(VacId, RequiredLevel, ReqField, _),
    kb_applicant(AppId, _, _, _, ProfileVerified),
    findall(Verified,
        ( kb_education(AppId, Level, Field, Verified),
          education_rank(Level, ApplicantRank),
          education_rank(RequiredLevel, RequiredRank),
          ApplicantRank >= RequiredRank,
          field_compatible(Field, ReqField)
        ),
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

legacy_education_status(AppId, VacId, Status, Rule, Summary) :-
    kb_applicant(AppId, ApplicantLevel, AppField, _, ProfileVerified),
    kb_vacancy(VacId, RequiredLevel, ReqField, _),
    ( education_rank(ApplicantLevel, ApplicantRank),
      education_rank(RequiredLevel, RequiredRank),
      ApplicantRank >= RequiredRank,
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

experience_eval(AppId, Min, Status, Rule, Summary) :-
    kb_applicant(AppId, _, _, Years, Verified),
    kb_applicant_exp(AppId, Potential),
    ( Years >= Min ->
        Status = matched, Rule = experience_meets_minimum,
        format(string(Summary), 'Verified experience ~2f yrs meets ~2f yrs minimum.', [Years, Min])
    ; Potential >= Min ->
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

qualification_level(null, "unknown") :- !.
qualification_level("", "unknown") :- !.
qualification_level(Raw, Level) :-
    ( atom(Raw) -> atom_string(Raw, Str) ; Str = Raw ),
    string_lower(Str, Lower),
    ( contains_any(Lower, ["ph.d", "phd", "doctorate"]) -> Level = "phd"
    ; contains_any(Lower, ["master", "msc", "mba", "m.sc"]) -> Level = "master"
    ; contains_any(Lower, ["bachelor", "bsc", "b.sc", "undergraduate"]) -> Level = "bachelor"
    ; contains_any(Lower, ["diploma", "associate", "certificate"]) -> Level = "diploma"
    ; Level = "unknown"
    ).

contains_any(Text, Terms) :-
    member(Term, Terms),
    sub_string(Text, _, _, _, Term), !.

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

status_points(matched, 100) :- !.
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

requirement_details(AppId, VacId, Details) :-
    kb_vacancy(VacId, ReqEdu, _, MinExp),
    ( ( ReqEdu == null ; ReqEdu == "" ) ->
        EducationDetails = []
    ; education_eval(AppId, VacId, EducationStatus, EduRule, _),
      EducationDetails = [_{category:education, value:ReqEdu, mandatory:true, verified_only:true, status:EducationStatus, weight:1, rule:EduRule}]
    ),
    ( MinExp > 0 ->
      experience_eval(AppId, MinExp, ExpStatus, ExpRule, _),
      ExperienceDetails = [_{category:experience, value:MinExp, mandatory:true, verified_only:true, status:ExpStatus, weight:1, rule:ExpRule}]
    ; ExperienceDetails = []
    ),
    findall(Detail,
        ( kb_requirement(VacId, Cat, Value, Mandatory, VerifiedOnly, Weight),
          requirement_detail_fact(AppId, Cat, Value, Mandatory, VerifiedOnly, Weight, Detail)
        ),
        RequirementDetails),
    append([EducationDetails, ExperienceDetails, RequirementDetails], Details).

requirement_detail_fact(AppId, Category, Value, Mandatory, VerifiedOnly, Weight, Detail) :-
    kb_applicant(AppId, _, _, _, ProfileVerified),
    applicant_evidence(AppId, Category, Value, Evidence),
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
    Detail = _{category:Category, value:Value, mandatory:Mandatory, verified_only:VerifiedOnly, status:Status, weight:Weight, rule:Rule}.

applicant_evidence(AppId, skill, Value, some(Verified)) :-
    kb_skill(AppId, Name, Verified),
    same_text(Name, Value), !.
applicant_evidence(AppId, certification, Value, some(Verified)) :-
    kb_certification(AppId, Name, Verified),
    same_text(Name, Value), !.
applicant_evidence(_, _, _, none).

mandatory_status(Details, Status) :-
    findall(S, (member(D, Details), get_dict(mandatory, D, true), get_dict(status, D, S)), States),
    ( member(missing, States) -> Status = unmet
    ; member(unverified, States) -> Status = review_required
    ; Status = matched
    ).

explanation(AppId, Score, Status, Details, RuleTrace, Explanation) :-
    findall(L, (member(D, Details), get_dict(status, D, matched), detail_label(D, L)), Matched),
    findall(L, (member(D, Details), get_dict(status, D, missing), detail_label(D, L)), Missing),
    findall(L, (member(D, Details), get_dict(status, D, unverified), detail_label(D, L)), Unverified),
    join_or_none(Matched, MatchedStr),
    join_or_none(Missing, MissingStr),
    join_or_none(Unverified, UnverifiedStr),
    maplist(trace_summary, RuleTrace, TraceParts),
    atomics_to_string(TraceParts, "; ", TraceStr),
    supporting_records_summary(AppId, SupportingStr),
    format(string(Explanation),
        'Matching score ~2f/100. Mandatory status: ~w. Matched: [~s]. Missing: [~s]. Unverified: [~s]. Criteria: ~s.~s Human review required.',
        [Score, Status, MatchedStr, MissingStr, UnverifiedStr, TraceStr, SupportingStr]).

supporting_records_summary(AppId, Summary) :-
    findall(Rel-Ver, kb_experience(AppId, _, _, Rel, Ver), Exps),
    findall(PVer, kb_project(AppId, _, _, PVer), Projs),
    ( Exps == [], Projs == [] ->
        Summary = ""
    ; include(is_relevant_exp, Exps, RelExps),
      include(is_verified_exp, RelExps, VerExps),
      length(RelExps, RelExpCount),
      length(VerExps, VerExpCount),
      include(==(true), Projs, VerProjs),
      length(Projs, ProjCount),
      length(VerProjs, VerProjCount),
      format(string(Summary), ' Supporting records: ~w/~w relevant experience, ~w/~w verified projects.', [VerExpCount, RelExpCount, VerProjCount, ProjCount])
    ).

is_relevant_exp(true-_).
is_verified_exp(_-true).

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
