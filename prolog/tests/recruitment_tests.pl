:- begin_tests(recruitment).
:- prolog_load_context(directory, TestDir), directory_file_path(TestDir, '../engine.pl', EnginePath), consult(EnginePath).

base_applicant(_{
    id:1, education_level:bachelor, field_of_study:"Computer Science", experience_years:3,
    profile_verified:true, skills:[_{name:"Python", verified:true}], certifications:[]
}).

base_vacancy(_{
    id:1, required_education:bachelor, education_field:"Computer Science", minimum_experience:2,
    weights:_{education:25, experience:25, skills:40, certifications:10},
    requirements:[_{category:skill, value:"Python", mandatory:true, verified_only:false}]
}).

test(full_match, [nondet]) :-
    base_applicant(A), base_vacancy(V), evaluate(A, V, R),
    get_dict(overall_score, R, Score), Score =:= 100,
    get_dict(mandatory_requirements_status, R, matched).

test(absent_evidence_is_unverified, [nondet]) :-
    base_applicant(A0), put_dict(_{profile_verified:false, skills:[]}, A0, A),
    base_vacancy(V), evaluate(A, V, R),
    get_dict(mandatory_requirements_status, R, review_required),
    get_dict(requirement_details, R, Details),
    member(D, Details), get_dict(value, D, "Python"), get_dict(status, D, unverified).

test(unmet_mandatory_is_separate_from_score, [nondet]) :-
    base_applicant(A0), put_dict(skills, A0, [], A),
    base_vacancy(V), evaluate(A, V, R),
    get_dict(mandatory_requirements_status, R, unmet),
    get_dict(overall_score, R, Score), Score < 100.

test(no_cert_requirements_normalizes_applicable_weights, [nondet]) :-
    base_applicant(A), base_vacancy(V),
    put_dict(_{requirements:[], required_education:null, minimum_experience:0}, V, V2),
    evaluate(A, V2, R), get_dict(overall_score, R, 0).

test(higher_degree_in_matching_field_satisfies_lower_threshold, [nondet]) :-
    base_applicant(A0), put_dict(education_level, A0, master, A),
    base_vacancy(V), evaluate(A, V, R),
    get_dict(requirement_details, R, Details),
    member(D, Details), get_dict(category, D, education), get_dict(status, D, matched).

test(higher_degree_in_unrelated_field_does_not_match, [nondet]) :-
    base_applicant(A0), put_dict(_{education_level:master, field_of_study:"History"}, A0, A),
    base_vacancy(V), evaluate(A, V, R),
    get_dict(requirement_details, R, Details),
    member(D, Details), get_dict(category, D, education), get_dict(status, D, missing).

test(preferred_unverified_requirement_does_not_fail_mandatory_status, [nondet]) :-
    base_applicant(A0), put_dict(_{skills:[_{name:"Python", verified:false}]}, A0, A),
    base_vacancy(V0), put_dict(requirements, V0,
        [_{category:skill, value:"Python", mandatory:false, verified_only:true}], V),
    evaluate(A, V, R), get_dict(mandatory_requirements_status, R, matched).

test(verified_only_requires_verified_evidence, [nondet]) :-
    base_applicant(A0), put_dict(skills, A0, [_{name:"Python", verified:false}], A),
    base_vacancy(V0), put_dict(requirements, V0,
        [_{category:skill, value:"Python", mandatory:true, verified_only:true}], V),
    evaluate(A, V, R), get_dict(mandatory_requirements_status, R, review_required).

test(unverified_experience_records_need_review, [nondet]) :-
    base_applicant(A0), put_dict(_{experience_years:0, potential_experience_years:4, profile_verified:false}, A0, A),
    base_vacancy(V), evaluate(A, V, R),
    get_dict(requirement_details, R, Details),
    member(D, Details), get_dict(category, D, experience), get_dict(status, D, unverified).

test(unverified_legacy_education_needs_review, [nondet]) :-
    base_applicant(A0), put_dict(_{profile_verified:false}, A0, A),
    base_vacancy(V), evaluate(A, V, R),
    get_dict(requirement_details, R, Details),
    member(D, Details), get_dict(category, D, education), get_dict(status, D, unverified),
    get_dict(mandatory_requirements_status, R, review_required).

test(empty_education_field_treated_as_unrestricted, [nondet]) :-
    base_applicant(A0), put_dict(field_of_study, A0, "Mathematics", A),
    base_vacancy(V0), put_dict(education_field, V0, "", V),
    evaluate(A, V, R),
    get_dict(overall_score, R, Score), Score =:= 100,
    get_dict(mandatory_requirements_status, R, matched).

test(mandatory_certification_missing_sets_unmet, [nondet]) :-
    base_applicant(A),
    base_vacancy(V0), put_dict(requirements, V0, [
        _{category:skill, value:"Python", mandatory:true, verified_only:false},
        _{category:certification, value:"AWS Cloud Practitioner", mandatory:true, verified_only:true}
    ], V),
    evaluate(A, V, R),
    get_dict(mandatory_requirements_status, R, unmet),
    get_dict(overall_score, R, Score), Score =:= 90,
    get_dict(rule_trace, R, Trace),
    member(T, Trace), get_dict(criterion, T, certifications), get_dict(criterion_score, T, 0),
    get_dict(weighted_contribution, T, 0).

test(rule_trace_and_explanation_include_weights_and_contributions, [nondet]) :-
    base_applicant(A),
    base_vacancy(V0), put_dict(requirements, V0, [
        _{category:skill, value:"Python", mandatory:true, verified_only:false},
        _{category:skill, value:"Docker", mandatory:false, verified_only:false}
    ], V),
    evaluate(A, V, R),
    get_dict(overall_score, R, Score), Score =:= 77.78,
    get_dict(rule_trace, R, Trace),
    member(SkillTrace, Trace), get_dict(criterion, SkillTrace, skills),
    get_dict(criterion_score, SkillTrace, SkillRaw), SkillRaw =:= 50,
    get_dict(weighted_contribution, SkillTrace, SkillContrib), SkillContrib =:= 22.22,
    get_dict(explanation, R, Exp),
    sub_string(Exp, _, _, _, "Matched:"),
    sub_string(Exp, _, _, _, "Missing:"),
    sub_string(Exp, _, _, _, "Unverified:"),
    sub_string(Exp, _, _, _, "Human review required.").

test(zero_weight_missing_skill_does_not_report_matched, [nondet]) :-
    base_applicant(A0), put_dict(skills, A0, [], A),
    base_vacancy(V0), put_dict(requirements, V0,
        [_{category:skill, value:"Python", mandatory:true, verified_only:false, weight:0}], V),
    evaluate(A, V, R),
    get_dict(mandatory_requirements_status, R, unmet),
    get_dict(rule_trace, R, Trace),
    member(SkillTrace, Trace), get_dict(criterion, SkillTrace, skills),
    get_dict(status, SkillTrace, missing).

test(degree_name_mapping_in_prolog, [nondet]) :-
    qualification_level("B.Sc. Software Engineering", "bachelor"),
    qualification_level("Master of Science in AI", "master"),
    qualification_level("Ph.D. Computer Science", "phd"),
    qualification_level("Associate Diploma", "diploma"),
    qualification_level("High School Certificate", "diploma"),
    qualification_level("Unrecognized Title", "unknown"),
    base_applicant(A0),
    put_dict(qualifications, A0, [_{qualification:"M.Sc. Computer Science", field:"Computer Science", verified:true}], A),
    base_vacancy(V),
    evaluate(A, V, R),
    get_dict(requirement_details, R, Details),
    member(D, Details), get_dict(category, D, education), get_dict(status, D, matched).

test(asserted_facts_cleaned_up_after_evaluation_and_error, [nondet]) :-
    base_applicant(A0),
    put_dict(_{
        experiences:[_{employer:"Acme", job_title:"Engineer", relevant:true, verified:true}],
        projects:[_{title:"Portal", technologies:"Python", verified:true}],
        certifications:[_{name:"AWS", verified:true}]
    }, A0, A),
    base_vacancy(V),
    evaluate(A, V, _),
    \+ kb_applicant(_, _, _, _, _),
    \+ kb_education(_, _, _, _),
    \+ kb_experience(_, _, _, _, _),
    \+ kb_skill(_, _, _),
    \+ kb_certification(_, _, _),
    \+ kb_project(_, _, _, _),
    \+ kb_vacancy(_, _, _, _),
    \+ kb_requirement(_, _, _, _, _, _),
    catch(
        setup_call_cleanup(
            assert_eval_facts(A, V, _, _),
            throw(simulated_error),
            clear_kb
        ),
        simulated_error,
        true
    ),
    \+ kb_applicant(_, _, _, _, _),
    \+ kb_project(_, _, _, _).

test(rank_candidates_orders_by_score_and_cleans_up, [nondet]) :-
    base_applicant(A1),
    base_applicant(A20), put_dict(_{id:2, skills:[]}, A20, A2),
    base_vacancy(V),
    rank_candidates([A2, A1], V, Ranked),
    Ranked = [First, Second],
    get_dict(applicant_id, First, 1),
    get_dict(rank, First, 1),
    get_dict(applicant_id, Second, 2),
    get_dict(rank, Second, 2),
    \+ kb_applicant(_, _, _, _, _).

test(rank_candidates_equal_score_ties_break_ascending_id_and_queries_records, [nondet]) :-
    base_applicant(A10), put_dict(_{
        id:1,
        experiences:[_{employer:"Acme", job_title:"Dev", relevant:true, verified:true}],
        projects:[_{title:"Matcher", technologies:"Prolog", verified:true}]
    }, A10, A1),
    base_applicant(A20), put_dict(id, A20, 2, A2),
    base_vacancy(V),
    rank_candidates([A2, A1], V, Ranked),
    Ranked = [First, Second],
    get_dict(applicant_id, First, 1),
    get_dict(applicant_id, Second, 2),
    get_dict(evaluation, First, Eval1),
    get_dict(explanation, Eval1, Exp1),
    sub_string(Exp1, _, _, _, "1/1 relevant experience"),
    sub_string(Exp1, _, _, _, "1/1 verified projects").

:- end_tests(recruitment).
