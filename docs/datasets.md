# Dataset sources and use

## O*NET 31.1 skill suggestion catalog

The app includes `data/onet_31_1_it_skill_suggestions.csv`, a project-sized extract from the official O*NET 31.1 database. It is loaded by the API and used in the vacancy form: HR selects a mapped occupation, browses its software and essential skill suggestions, and chooses which skills to add to the vacancy criteria.

The extract has 1,324 software skill examples and 50 essential skills (the ten highest O*NET importance ratings for each of five occupations), for 1,374 rows total. It preserves O*NET's Hot Technology and In Demand flags for software examples and the Importance rating for essential skills. These are suggestions for the job description; they do not represent applicant evidence and are not automatically added to a vacancy or used as hiring truth.

| Demo role | O*NET-SOC | O*NET occupation |
|---|---|---|
| Software Engineer | 15-1252.00 | Software Developers |
| Database Administrator | 15-1242.00 | Database Administrators |
| Network Administrator | 15-1244.00 | Network and Computer Systems Administrators |
| Data Analyst | 15-2051.00 | Data Scientists |
| IT Support Specialist | 15-1232.00 | Computer User Support Specialists |

The Data Analyst mapping uses the closest available data-focused occupation in this small demo catalog; it is an approximation, not an equivalence. O*NET occupation descriptions should be reviewed before applying the mapping to a real position.

### Source, attribution, and transformation

- Source release: O*NET Database 31.1, downloaded December 24, 2026.
- Source files: `software_skills.csv` and `essential_skills.csv` from the [official O*NET database download page](https://www.onetcenter.org/database.html).
- Source license: [O*NET Database 31.1 license](https://www.onetcenter.org/license_db.html), Creative Commons Attribution 4.0 International (CC BY 4.0).
- Attribution: O*NET 31.1 Database by the U.S. Department of Labor, Employment and Training Administration. This project subset is modified by selecting five occupations and the ten highest importance-rated essential skills per occupation, and by adding demo role mappings. O*NET data does not represent endorsement by the Department of Labor.

The full source files are not required at runtime. The checked-in CSV is the exact subset served by `GET /api/datasets/onet/occupations` and `GET /api/datasets/onet/occupations/{code}/skills`.

## Demo and evaluation records

Application seed data and rule-test cases are fictional and authored for this project. Expected matches, unmet requirements, unverified information, scores, and ranking ties are explicit test expectations. Synthetic results validate implementation behavior; they do not measure real-world hiring accuracy or fairness.

## Optional resume/job corpora

No external resumes or job-advertisement corpus is used. A dataset's code repository license does not necessarily cover its underlying resumes or job advertisements. Verify source-data rights, privacy, anonymization, intended use, representativeness, and label construction before use; never treat historical recommendations as hiring truth without qualification.
