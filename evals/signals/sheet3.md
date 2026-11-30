# Signals hand check

Rules version 3, written by `run.ts`. One block per posting: n · stratum · id · title, then one line per signal (quotes cut at 220 characters here only). Fill `check:` with ok, or what is wrong. `heading` is the section the rules put the sentence in. This is a hand check of precision, not the user's labels.

Quotes not found word for word in their text: 0.

## Sample: sample3.json, 77 job board postings (held out only if no rules version was tuned on this file)

**1** · opt · `ashby:firecrawl:f5366bbb-1f86-4274-a898-651e8f4a6b72` · Creator Program Manager (UGC)
- salary: 169000-205000 USD year ote=false | "Salary Range: $169,000–$205,000 USD/year (SF) / $138,000–$149,000 CAD/year (Toronto)" | check: 
- equity | "Equity Range: Competitive equity." | check: 
- opt_cpt: yes | "In the US, we also support H-1B transfers, F-1 OPT and STEM OPT, TN (Canada and Mexico), and E-3 (Australia)." | check: ok
- pending: years (3) | "Experience: 3+ years running UGC, creator, or influencer programs" | check: 
- pending: sponsorship | "In the US, we also support H-1B transfers, F-1 OPT and STEM OPT, TN (Canada and Mexico), and E-3 (Australia)." | check: pending (model)
- pending: sponsorship | "We're not able to sponsor new H-1B visas for candidates outside the US." | check: pending (model)
- pending: sponsorship | "For Canada, we'll consider work permit sponsorship case by case through our Toronto Hub." | check: pending (model)

**2** · opt · `greenhouse:yugabyte:4712032006` · Enterprise Account Executive, Midwest
- salary: 300000-360000 USD year ote=true | "The cash compensation for this role is market-competitive, with an OTE of $300,000-$360,000 made up of base and uncapped commission." | check: 
- equity | "Our packages also include equity and benefits including competitive health plans, retirement plans, and unlimited paid time off (PTO)." | check: 
- opt_cpt: yes | "We’re happy to consider candidates who need an H-1B transfer or extension, as well as candidates in the U.S. on F-1 status (including CPT or OPT) who would need to change to H-1B status." | check: ok
- pending: sponsorship | "Regarding visa sponsorship: Due to recent changes in U.S. immigration policy, we’re currently unable to sponsor new H-1B visas for candidates outside the United States." | check: pending (model)
- pending: sponsorship | "We’re happy to consider candidates who need an H-1B transfer or extension, as well as candidates in the U.S. on F-1 status (including CPT or OPT) who would need to change to H-1B status." | check: pending (model)

**3** · opt · `ashby:thinkingmachines:9f346787-6193-4045-937f-4354d39c2a74` · People Operations
- salary: 275000-325000 USD year ote=false | "Compensation: Depending on background, skills and experience, the expected annual salary range for this position is $275,000 - $325,000 USD." | check: 
- visa: sponsors | "Visa sponsorship: We sponsor visas." | check: 
- sponsorship: yes | "Visa sponsorship: We sponsor visas." | check: ok
- citizenship: no basis=sponsorship | "Visa sponsorship: We sponsor visas." | check: ok
- relocation: yes | "Benefits: Thinking Machines offers generous health, dental, and vision benefits, unlimited PTO, paid parental leave, and relocation support as needed." | check: ok
- pending: opt_cpt | "Own immigration case management in coordination with outside counsel across a range of visa types (H-1B, O-1A, EB-1A, PERM, CPT/OPT, and others), including RFE response management and policy monitoring." | check: pending (model)

**4** · opt · `ashby:sprig:b3f2e1e4-8cb4-49a5-aabf-40501c89c41d` · Customer Success Engineer
- years: 2 required | heading: none | "2-4+ years of experience as customer support engineer" | check: 
- salary: 120000-150000 USD year ote=false | "The base salary range for this full-time position is $120,000 - $150,000 + Equity + Benefits." | check: 
- equity | "Competitive Employee Equity" | check: 
- k401 | "401K Program" | check: 
- opt_cpt: yes | "Sprig Technologies Inc. requires that candidates on F-1 student visas have at least two years of remaining Optional Practical Training (OPT) at the time of hire." | check: ok

**5** · opt · `greenhouse:agency:4864011101` · AI Training Generalist (No Prior Experience Needed) - Freelance AI Trainer Project
- salary: 20-20 USD hour ote=false | "We offer a pay of $20 per hour." | check: 
- visa: no_sponsorship | "Important Note: Meridial Marketplace powered by Invisible Technologies does not sponsor or support any visa or work authorization status for contractors engaged on any project opportunity, including but not limited to F-…" | check: 
- sponsorship: no | "Important Note: Meridial Marketplace powered by Invisible Technologies does not sponsor or support any visa or work authorization status for contractors engaged on any project opportunity, including but not limited to F-…" | check: ok
- opt_cpt: no | "Important Note: Meridial Marketplace powered by Invisible Technologies does not sponsor or support any visa or work authorization status for contractors engaged on any project opportunity, including but not limited to F-…" | check: ok

**6** · opt · `greenhouse:distrokid:4323002009` · Growth Product Manager (Senior to Staff)
- years: 7 required | heading: required | "7+ years in product, including 5+ years working directly in growth" | check: 
- salary: 100000-110000 GBP year ote=false | "SENIOR LEVEL: £100,000–£110,000" | check: 
- visa: no_sponsorship | "Sponsorship: Not available." | check: 
- k401 | "Retirement plans (401k, SIPP, RRSP, etc.), Health insurance, Generous paid time off, Parental leave, Home office allowance, Flexible work schedules, Paid and discounted subscriptions, Regular engagement activities" | check: 
- sponsorship: no | "Sponsorship: Not available." | check: ok
- opt_cpt: no | "We cannot sponsor visas, work permits, or extensions in any country, including OPT/CPT, PGWP, Graduate Route, or similar programs." | check: ok

**7** · opt · `ashby:illumio:c7efc869-b5da-48ca-a6ce-defc15525a34` · Technical Program Manager Intern
- visa: no_sponsorship | "Illumio does not provide immigration sponsorship for internship positions; however, candidates who are independently eligible for employment authorization, including eligible F-1 students who obtain appropriate CPT or OP…" | check: 
- sponsorship: no | "Illumio does not provide immigration sponsorship for internship positions; however, candidates who are independently eligible for employment authorization, including eligible F-1 students who obtain appropriate CPT or OP…" | check: ok
- opt_cpt: yes | "Illumio does not provide immigration sponsorship for internship positions; however, candidates who are independently eligible for employment authorization, including eligible F-1 students who obtain appropriate CPT or OP…" | check: ok

**8** · opt · `ashby:delinea:c3fe6861-88d6-4d2e-b313-535a8e3158e0` · Staff or Principal Product Security Engineer
- years: 12 required | heading: required | "Twelve (12) years of professional work experience in Cybersecurity with a minimum of seven years in a Product Security role that includes Security Architecture, Threat Modeling, Secure Design, AppSec tooling, Cloud Secur…" | check: 
- visa: sponsors | "This includes, but is not limited to: F1-OPT, F1-CPT, H-1B, TN, L-1, J1, etc." | check: 
- sponsorship: yes | "This includes, but is not limited to: F1-OPT, F1-CPT, H-1B, TN, L-1, J1, etc." | check: WRONG: list after a refusal, should be no
- citizenship: no basis=sponsorship | "This includes, but is not limited to: F1-OPT, F1-CPT, H-1B, TN, L-1, J1, etc." | check: WRONG: follows the #8 sponsorship error
- pending: opt_cpt | "This includes, but is not limited to: F1-OPT, F1-CPT, H-1B, TN, L-1, J1, etc." | check: pending (model)

**9** · opt · `ashby:neko-health:1d166714-0cff-425f-a96f-f263b72b4548` · Medical Assistant
- years: 3 required | heading: required | "3+ years of clinical experience in a patient-facing role" | check: 
- k401 | "401(k) Retirement Plan" | check: 

**10** · opt · `greenhouse:beam:4753154005` · Saturday Teaching Assistant (Part Time - BEAM Gateway)
- salary: 19-19 USD hour ote=false | "Compensation: $19/hour (Light breakfast and lunch will be provided during program days and faculty/staff orientation)" | check: 
- visa: no_sponsorship | "We are unable to sponsor or take over sponsorship of employment visas at this time." | check: 
- sponsorship: no | "We are unable to sponsor or take over sponsorship of employment visas at this time." | check: ok
- opt_cpt: yes | "International students able to obtain CPT or OPT are welcome to apply." | check: ok

**11** · opt · `greenhouse:judihealth:5072174008` · Account Manager, PBM
- years: 5 required | heading: required | "5+ years of proven experience in PBM / health plan, benefits consulting, healthcare" | check: 
- visa: no_sponsorship | "Visa Sponsorship: Judi Health does not provide sponsorship to any candidates." | check: 
- sponsorship: no | "Visa Sponsorship: Judi Health does not provide sponsorship to any candidates." | check: ok
- opt_cpt: no | "This includes, but is not limited to those that require H1-B, TN, OPT, etc. Candidates must have authorization to work in the US at the time of application and throughout employment." | check: ok

**12** · opt · `ashby:inovalon:d113bebd-fb88-420c-aebc-437003ff5cca` · Principal Sales Engineer
- years: 8 required | heading: required | "8+ years of progressive experience in real-world data (RWD), healthcare data, or data analytics consulting." | check: 
- visa: no_sponsorship | "This position is not eligible for immigration sponsorship (e.g. H-1B, TN, or E-3)." | check: 
- sponsorship: no | "This position is not eligible for immigration sponsorship (e.g. H-1B, TN, or E-3)." | check: ok

**13** · opt · `greenhouse:sumologic:8412074` · Named Accounts Account Executive
- salary: 141000-160000 USD year ote=false | "The expected annual base salary range for this position is $141,000 - $160,000." | check: 
- visa: no_sponsorship | "At this time, we are not able to offer new non-immigrant visa sponsorship or OPT hiring for this position." | check: 
- equity | "In addition to base pay, certain roles are eligible to participate in our bonus or commission plans and equity awards." | check: 
- k401 | "We also offer a comprehensive benefits package, including medical, dental, and vision insurance, a 401(k) retirement plan, and paid time off." | check: 
- sponsorship: no | "At this time, we are not able to offer new non-immigrant visa sponsorship or OPT hiring for this position." | check: ok
- pending: years (5) | "Experience: 5+ years of quota-carrying B2B software/SaaS enterprise sales experience with a track record of quota over-achievement selling to technical audiences (IT Operations, Security, DevOps)." | check: 
- pending: opt_cpt | "At this time, we are not able to offer new non-immigrant visa sponsorship or OPT hiring for this position." | check: pending (model)

**14** · opt · `ashby:perplexity:441daa65-5fd9-499d-91ac-acecdc1952d2` · Global Mobility Lead
- years: 6 required | heading: required | "6+ years of experience in global mobility, with real ownership of cross-border moves and immigration casework, not just vendor hand-offs." | check: 
- equity | "Stand up mobility dashboards: case volume, cycle time, cost per move, band penetration, offer-to-band variance, and equity-gap trend." | check: 
- opt_cpt: yes | "Manage employment-based immigration casework in partnership with outside counsel: H-1B (including cap-subject and change-of-employer/AC21 timing), L-1, TN, E-3, O-1, F-1 OPT/CPT, and employer-sponsored permanent residenc…" | check: WRONG: a job duty, should be not stated

**15** · opt · `greenhouse:everlaw:4713575006` · Senior Manager, User Experience Research
- years: 8 required | heading: required | "You have at least 8 years of user research experience, with a track record of shaping product strategy for complex B2B SaaS, enterprise, data-heavy, or regulated products." | check: 
- visa: no_sponsorship | "Please note that at this time, Everlaw is not sponsoring F-1 visas, including OPT, for this role." | check: 
- sponsorship: no | "Please note that at this time, Everlaw is not sponsoring F-1 visas, including OPT, for this role." | check: ok
- opt_cpt: no | "Please note that at this time, Everlaw is not sponsoring F-1 visas, including OPT, for this role." | check: ok

**16** · citizen · `lever:hermeus:1bc5c858-1b04-4093-80a0-2ba3491afc60` · Mechanical Engineering Intern - Fall 2027
- visa: citizens_only | "The person hired will have access to information and items subject to U.S. export controls, and therefore, must either be a “U.S." | check: 
- citizenship: yes basis=stated | "The person hired will have access to information and items subject to U.S. export controls, and therefore, must either be a “U.S." | check: ok

**17** · citizen · `greenhouse:nitricity:4750588005` · Thermal Design Engineer II / Senior Thermal Design Engineer
- years: 2 required | heading: required | "BS in Mechanical, Chemical, or Aerospace Engineering or a related field with 2+ years of relevant experience, or MS, with a focus on fluid mechanics, heat transfer, combustion, or reacting flows." | check: 
- salary: 110000-150000 USD year ote=false | "Annual Base Salary $110,000/yr - $150,000/yr" | check: 
- k401 | "401k plan with matching" | check: 

**18** · citizen · `greenhouse:parachutehealth:5272459007` · Account Executive, HME Provider Sales
- salary: 80000-100000 USD year ote=false | "$80,000 - $100,000 + Commission" | check: 
- visa: no_sponsorship | "This role is not eligible for employer visa sponsorship." | check: 
- equity | "Equity Incentive Plan" | check: 
- k401 | "401(k) Retirement Plan" | check: 
- sponsorship: no | "This role is not eligible for employer visa sponsorship." | check: ok

**19** · citizen · `greenhouse:spacex:8904356002` · Automation & Controls Engineer, PCB (Starlink/Starmind)
- years: 1 required | heading: required | "1+ years of experience with high-speed manufacturing, controls and automation, and/or programming" | check: 
- visa: citizens_only | "To conform to U.S. Government export regulations, applicant must be a (i) U.S. citizen or national, (ii) U.S. lawful, permanent resident (aka green card holder), (iii) Refugee under 8 U.S.C. § 1157, or (iv) Asylee under …" | check: 
- citizenship: yes basis=stated | "To conform to U.S. Government export regulations, applicant must be a (i) U.S. citizen or national, (ii) U.S. lawful, permanent resident (aka green card holder), (iii) Refugee under 8 U.S.C. § 1157, or (iv) Asylee under …" | check: ok

**20** · citizen · `ashby:aureliussystems:8c8f823b-e603-4b01-8a95-30166bb21560` · Electrical Engineer
- visa: citizens_only | "U.S. person status, required for export control" | check: 
- citizenship: yes basis=stated | "U.S. person status, required for export control" | check: ok

**21** · citizen · `ashby:headway:f2437c6e-22ab-479f-9c1d-52f61bbb6e73` · Senior Manager, Accounting
- years: 10 required | heading: none | "10+ years of accounting and/or audit experience, including at least 5 years managing a team" | check: 
- k401 | "Medical, dental, vision, HSA/FSA, 401(k) including match for 2027 (!), Carrot Fertility reimbursement, and paid parental, medical and caregiver leave." | check: 

**22** · citizen · `ashby:goveagle:1698e3fd-1b1d-4d69-9f1e-6c34d3b3f337` · Founding Product Manager
- visa: citizens_only | "U.S. citizen (required): this role works with customer data subject to export controls." | check: 
- k401 | "Benefits: medical, dental, and vision insurance; 401(k); generous PTO." | check: 
- citizenship: yes basis=stated | "U.S. citizen (required): this role works with customer data subject to export controls." | check: ok
- pending: years (3) | "3+ years as a product manager at a software company, ideally B2B, where you owned features from discovery through launch." | check: 

**23** · citizen · `lever:finn:fc5d1573-a0ef-4152-804f-099fb622b3b8` · Internship B2B Sales (m/w/d)
- none | check: 

**24** · citizen · `greenhouse:algolia:6078955004` · Director, Engineering, AI Search
- years: 8 required | heading: required | "8–12+ years of engineering experience, including 3–5+ years managing multiple teams or managing through managers" | check: 

**25** · citizen · `ashby:semperis:feb7912b-79c4-46ba-9631-fb83b4abede2` · Global Compensation Partner
- years: 4 required | heading: required | "4+ years of compensation experience, including job matching, leveling, and market pricing across multiple countries" | check: 
- visa: no_sponsorship | "**We are unable to sponsor for this position" | check: 
- equity | "Keep compensation and equity records accurate, build standard reports, and answer pay and promotion questions from leaders, HR Business Partners, and Finance." | check: 
- sponsorship: no | "**We are unable to sponsor for this position" | check: ok

**26** · citizen · `greenhouse:epirus:6142451004` · FPGA Engineer
- years: 2 required | heading: required | "2+ years of technical experience" | check: 
- visa: citizens_only | "US Citizen and/or Permanent Resident (future US Security Clearance will be required)" | check: 
- citizenship: yes basis=stated | "US Citizen and/or Permanent Resident (future US Security Clearance will be required)" | check: ok

**27** · citizen · `greenhouse:databricks:8899464002` · Delivery Solutions Architect - Public Sector (Federal)
- years: 7 required | heading: none | "7+ years of experience where you have been accountable for technical project/program delivery within the domain of Data and AI and where you can contribute to technical debate and design choices with customers" | check: 
- visa: citizens_only | "Due to federal contract requirements and client site access obligations, U.S. citizenship is required to access classified information." | check: 
- equity | "The total compensation package for this position may also include eligibility for annual performance bonus, equity, and the benefits listed above." | check: 
- citizenship: yes basis=stated | "Due to federal contract requirements and client site access obligations, U.S. citizenship is required to access classified information." | check: ok

**28** · citizen · `ashby:revel:890b7d99-292e-4586-82f5-e143767bbcbb` · Security Engineer
- years: 7 required | heading: required | "7+ years of hands-on security engineering experience, with real depth in infrastructure security across cloud, on-prem, and physical systems" | check: 
- equity | "Equity — All full-time employees receive equity, ensuring that you share in Revel's success and growth." | check: 
- k401 | "401(k) — Save for your future with our 401(k) plan." | check: 

**29** · citizen · `ashby:taktile:d56d9c0d-5585-43d1-bc94-304bcc4ba11f` · Senior Forward Deployed Engineer
- years: 4 required | heading: required | "You bring 4-6 years of engineering or technical deployment experience that includes customer-facing work." | check: 
- equity | "Receive a top-of-market equity and cash compensation package." | check: 

**30** · citizen · `ashby:opencall:ab591f73-7b23-404d-b0ed-5c3287af5d34` · Operations Lead
- years: 4 required | heading: required | "You have 4+ years of experience in startup operations, BizOps, strategy, implementation, customer operations, product operations, consulting, banking, private equity, or founder-facing roles." | check: 
- salary: 130000-190000 USD year ote=false | "Compensation: $130K–$190K salary, plus equity" | check: 
- visa: citizens_only | "Visa: US citizen / visa only" | check: 
- equity | "Compensation: $130K–$190K salary, plus equity" | check: 
- citizenship: yes basis=stated | "Visa: US citizen / visa only" | check: WRONG: "citizen / visa", unclear

**31** · citizen · `greenhouse:axonius:8197333003` · Senior Technical Account Manager
- years: 5 required | heading: required | "5+ years of customer-facing experience as a Technical Account Manager, Solutions Engineer, or Technical Delivery Consultant within the cybersecurity domain." | check: 
- visa: citizens_only | "Active Israel Security Clearance." | check: 
- equity | "Development, Ownership & Equity — stock options for all, equity refreshes, individual learning budgets, and AI tools." | check: 
- citizenship: yes basis=stated | "Active Israel Security Clearance." | check: WRONG (doubtful): Israeli clearance

**32** · citizen · `ashby:cosine:454758d5-cc92-487c-b39e-63d6ffbbba57` · Chief Deployment Officer / Head of Deployment
- none | check: 

**33** · citizen · `lever:triallibrary:e2711e4b-6fde-40e3-847f-fd7e6a86da58` · Chief Commercial Officer
- years: 12 required | heading: required | "12+ years of progressive commercial leadership experience in life sciences, healthcare, or digital health, including time at an early-stage or high-growth company." | check: 
- equity | "Competitive compensation, equity, and benefits commensurate with experience" | check: 

**34** · sponsor · `ashby:ctgt:f657c2f5-125e-42b6-a68a-646bbea3d155` · Software Engineering Intern (Summer 2027)
- visa: sponsors | "We sponsor US visas" | check: 
- sponsorship: yes | "We sponsor US visas" | check: ok
- citizenship: no basis=sponsorship | "We sponsor US visas" | check: ok

**35** · sponsor · `ashby:profound:043bb5b3-3f78-45d8-a115-fb10f4ed3b09` · Member of Technical Staff, Backend
- years: 4 required | heading: required | "4+ years of experience" | check: 
- salary: 175000-265000 USD year ote=false | "For this role, the expected base salary range is $175,000 to $265,000 (NYC and SF)." | check: 
- visa: sponsors | "We are happy to support visa sponsorship for qualified international candidates." | check: 
- equity | "Profound’s total compensation package is designed to be competitive and includes base salary, equity, and a full range of benefits and perks." | check: 
- sponsorship: yes | "We are happy to support visa sponsorship for qualified international candidates." | check: ok
- citizenship: no basis=sponsorship | "We are happy to support visa sponsorship for qualified international candidates." | check: ok

**36** · sponsor · `ashby:junction:f54b61ac-5744-40fc-93d0-fd74e67de4b5` · Product Engineer
- salary: 90000-130000 GBP year ote=false | "Salary: £90K - £130K + equity" | check: 
- visa: no_sponsorship | "We do not sponsor visas right now given our stage" | check: 
- equity | "Salary: £90K - £130K + equity" | check: 
- k401 | "4% monthly contribution to pension/401k" | check: 
- sponsorship: no | "We do not sponsor visas right now given our stage" | check: ok
- pending: years (10) | "Our vision is to predict and diagnose disease 10 years earlier and 100x cheaper." | check: 

**37** · sponsor · `greenhouse:recidiviz:4657637006` · Data Analyst
- years: 2 required | heading: none | "Experience: 2+ years of full-time, professional work experience" | check: 
- salary: 97000-97000 USD year ote=false | "Compensation: $97,000" | check: 
- visa: no_sponsorship | "Visa sponsorship: Not available" | check: 
- k401 | "401(k) retirement plan with 5% company match and no vesting period" | check: 
- sponsorship: no | "Visa sponsorship: Not available" | check: ok

**38** · sponsor · `greenhouse:mark43:6829244` · AI - Enabled Software Engineer
- years: 5 required | heading: none | "5+ years of professional software engineering experience" | check: 
- visa: no_sponsorship | "We are unable to sponsor or take over sponsorship of an employment visa at this time." | check: 
- sponsorship: no | "We are unable to sponsor or take over sponsorship of an employment visa at this time." | check: ok

**39** · sponsor · `ashby:welltheory:17b3bc2c-a70f-4823-9c27-69c6486a9cb2` · Head of Engineering
- visa: no_sponsorship | "We are unable to provide visa sponsorship at this time." | check: 
- sponsorship: no | "We are unable to provide visa sponsorship at this time." | check: ok

**40** · sponsor · `ashby:alljoined:6042ab09-029e-492a-b903-f8fa8dbe78a7` · Shoot Your Shot
- equity | "Generous equity for full time staff." | check: 
- k401 | "3% 401k matching" | check: 
- pending: sponsorship | "Visa sponsorship" | check: pending (model)

**41** · sponsor · `lever:gridware:a6e40015-556a-4379-958e-5855dee85a55` · Staff Software Engineer, Full Stack
- years: 8 required | heading: required | "8+ years building and operating large-scale production systems, including scaling them through rapid growth." | check: 
- visa: no_sponsorship | "**At this time, Gridware is unable to provide visa sponsorship or immigration support for this role." | check: 
- sponsorship: no | "**At this time, Gridware is unable to provide visa sponsorship or immigration support for this role." | check: ok

**42** · sponsor · `lever:acceldata:9c1e2902-deb2-4577-8028-8bdf9adc1b48` · Enterprise Account Executive - Central
- visa: no_sponsorship | "This position does not provide visa sponsorship." | check: 
- k401 | "-401(k) retirement plan" | check: 
- sponsorship: no | "This position does not provide visa sponsorship." | check: ok
- pending: years (7) | "7+ years of quota-carrying, enterprise software sales into the Fortune 500 with a proven track record of exceeding quota." | check: 

**43** · sponsor · `ashby:jellyfish:30811289-8a28-420e-8c61-df639233730c` · Senior Field Marketing Manager
- visa: no_sponsorship | "We are unable to sponsor or take over sponsorship of an employment visa at this time." | check: 
- sponsorship: no | "We are unable to sponsor or take over sponsorship of an employment visa at this time." | check: ok

**44** · sponsor · `greenhouse:automox:5478171008` · Go-To-Market Engineer
- visa: no_sponsorship | "We are not able to sponsor work visas at this time." | check: 
- equity | "In addition, the total compensation package includes bonus, equity and benefits." | check: 
- k401 | "🏦 401K Match" | check: 
- sponsorship: no | "We are not able to sponsor work visas at this time." | check: ok

**45** · sponsor · `ashby:simple-ai:80b2b39d-54cb-4937-b19a-7c09d7ed22e3` · Channel Partnerships Manager
- years: 4 required | heading: required | "4+ years of experience in channel partnerships, business development, or B2B sales, with examples of relationships you turned into business opportunities." | check: 
- visa: no_sponsorship | "Please note: At this time, Simple AI is unable to provide employment visa sponsorship for this role." | check: 
- equity | "Competitive salary & meaningful equity" | check: 
- sponsorship: no | "Please note: At this time, Simple AI is unable to provide employment visa sponsorship for this role." | check: ok

**46** · sponsor · `greenhouse:calahealth:6249877004` · Therapy Access Specialist
- years: 3 required | heading: none | "3-5 years of medical insurance experience, preferably at a medical device company" | check: 

**47** · sponsor · `ashby:andromedasurgical:d1bbc50a-cf81-43f5-8ded-7a82163113a1` · Machine Learning Engineer
- visa: sponsors | "Visa sponsorship available for eligible candidates" | check: 
- equity | "Competitive salary and equity package" | check: 
- k401 | "401(k) retirement plan" | check: 
- sponsorship: yes | "Visa sponsorship available for eligible candidates" | check: ok
- citizenship: no basis=sponsorship | "Visa sponsorship available for eligible candidates" | check: ok

**48** · sponsor · `ashby:drivewealth:924204e1-fc47-4c26-b894-578e140fd4e2` · Senior Product Owner, Options
- years: 7 required | heading: none | "7+ years of experience in product management, business analysis, engineering, or consulting in a trading platform or brokerage environment, with exposure to equities or options trading, execution, clearing, or settlement" | check: 
- salary: 195000-215000 USD year ote=false | "Pay Range: $195,000 – $215,000 USD" | check: 
- visa: no_sponsorship | "Applicants must be authorized to work for any employer in the U.S. DriveWealth does not sponsor or take over sponsorship of an employment visa at this time." | check: 
- sponsorship: no | "Applicants must be authorized to work for any employer in the U.S. DriveWealth does not sponsor or take over sponsorship of an employment visa at this time." | check: ok

**49** · reloc · `greenhouse:hopscotchprimarycare:6160954004` · Advanced Practice Provider
- years: 3 required | heading: required | "A minimum of three years’ experience in a primary care specialty (internal medicine, geriatrics, family medicine)" | check: 
- k401 | "401k plan with 4% company match + no vesting period $720 - $1,000 added to employee Health Savings Account annually for eligible health plans" | check: 
- relocation: yes | "Relocation and/or sign-on bonuses available" | check: ok

**50** · reloc · `ashby:metriport:c082def6-0ad8-4ebc-b367-61f90fed8d83` · Senior Implementation Engineer
- years: 6 required | heading: required | "You have 6+ years experience supporting software implementation" | check: 

**51** · reloc · `ashby:vapi:50d82ec9-720a-4aea-9a2d-c502786f737e` · Enterprise Account Executive
- years: 5 required | heading: required | "5+ years of enterprise SaaS or infrastructure sales experience, with a track record of exceeding quota." | check: 
- equity | "Real stake: We offer a competitive salary and excellent equity ownership" | check: 

**52** · reloc · `ashby:overview:cc471123-d4e9-462c-bba9-60e13afcf268` · HR & Admin Manager, China
- years: 5 required | heading: required | "5+ years in HR and office administration." | check: 

**53** · reloc · `ashby:pulse:4935a638-7f2e-461d-ac2b-76fd7460893d` · Machine Learning Engineer
- years: 3 required | heading: required | "3+ years in applied ML or research, or strong open source record" | check: 
- equity | "Competitive base salary plus equity, performance-based bonus, relocation assistance for Bay Area moves, daily meal stipend, medical, vision, and dental coverage." | check: 
- relocation: yes | "Competitive base salary plus equity, performance-based bonus, relocation assistance for Bay Area moves, daily meal stipend, medical, vision, and dental coverage." | check: ok
- pending: sponsorship | "Sponsorship" | check: pending (model)
- pending: sponsorship | "Sponsorship available." | check: pending (model)

**54** · reloc · `greenhouse:aviatrix:4697236005` · Staff Engineer SDET
- years: 6 required | heading: required | "6+ years of experience in software development or test engineering, with strong emphasis on infrastructure, scale testing, or platform engineering" | check: 
- salary: 189303-222710 USD year ote=false | "The annual base salary range for this full-time position is $189,303-$222,710 + benefits + 401(k) match + equity and is bonus eligible." | check: 
- equity | "The annual base salary range for this full-time position is $189,303-$222,710 + benefits + 401(k) match + equity and is bonus eligible." | check: 
- k401 | "The annual base salary range for this full-time position is $189,303-$222,710 + benefits + 401(k) match + equity and is bonus eligible." | check: 
- relocation: no | "**This is a HYBRID role and requires to be onsite 2-3 days in our Santa Clara office (no relocation assistance available)" | check: ok

**55** · reloc · `greenhouse:helsing:4968741101` · (Senior) Programme Manager Mission Systems
- relocation: yes | "Relocation support: up to €2,500 and 4 weeks temporary accommodation" | check: ok

**56** · reloc · `ashby:garage:5e8d425e-e2b3-4bdd-b8e1-68c54274c878` · Strategic Partnerships
- years: 2 required | heading: required | "2+ years in strategic partnerships, business development, banking/consulting, startups, or related roles, with a track record of building impactful partnerships" | check: 
- equity | "Competitive salary and stock options" | check: 
- k401 | "401(k) w/ employer match" | check: 
- relocation: yes | "Relocation assistance" | check: ok

**57** · reloc · `ashby:astronomer:487162d9-eaf7-4423-9595-be651ef67628` · Regional Sales Director, Southwestern US
- years: 5 required | heading: required | "5+ years leading first-line Enterprise AE teams with consistent quota attainment." | check: 
- salary: 425000-450000 USD year ote=true | "The estimated OTE for this role ranges from $425,000 - $450,000, along with an equity component." | check: 
- equity | "The estimated OTE for this role ranges from $425,000 - $450,000, along with an equity component." | check: 
- relocation: no | "Relocation assistance is not offered at this time." | check: ok

**58** · reloc · `ashby:wafer:f748b09e-09a9-4839-a022-70c3dcee6558` · Member of Technical Staff, Platform
- visa: sponsors | "Visa sponsorship available." | check: 
- sponsorship: yes | "Visa sponsorship available." | check: ok
- citizenship: no basis=sponsorship | "Visa sponsorship available." | check: ok
- relocation: yes | "Relocation allowance and benefits." | check: ok

**59** · reloc · `ashby:flint:8f21c88b-0da0-46fa-8411-8470ed97d412` · Forward Deployed Product Manager
- equity | "Ownership in an early-stage company through competitive equity" | check: 

**60** · reloc · `greenhouse:bird:7999441003` · General Expression of Interest: Operations
- years: 1 required | heading: none | "Experience: 1–8+ years of experience in operations, logistics, supply chain, maintenance, or facility management (level dependent on specific role)." | check: 

**61** · reloc · `ashby:kernel:2284d90b-f0d2-41fd-bb51-e215184f71e7` · Engineering Manager
- years: 8 required | heading: none | "8+ years software engineering experience" | check: 
- salary: 130000-170000 GBP year ote=false | "💰 Salary: £130,000 – £170,000 + equity" | check: 
- visa: sponsors | "We sponsor visas for exceptional candidates and provide relocation support for those moving to London." | check: 
- equity | "💰 Salary: £130,000 – £170,000 + equity" | check: 
- sponsorship: yes | "We sponsor visas for exceptional candidates and provide relocation support for those moving to London." | check: ok
- citizenship: no basis=sponsorship | "We sponsor visas for exceptional candidates and provide relocation support for those moving to London." | check: ok
- relocation: yes | "We sponsor visas for exceptional candidates and provide relocation support for those moving to London." | check: ok

**62** · reloc · `ashby:vals-ai:01fd3303-90a1-45a2-8fca-2e7e4e93f3b7` · Member of Technical Staff - Research, Cyber
- relocation: yes | "Location: We are an in-person team in San Francisco and will support relocation or transportation as needed." | check: ok

**63** · reloc · `ashby:hud:ed3cca5d-1662-4312-9756-8cb61d63d4cf` · Product Manager, Platform
- salary: 130000-225000 USD year ote=false | "San Francisco (and other major US cities): $130,000 - $225,000" | check: 
- visa: sponsors | "Visa Sponsorship: We provide support for relocation and visas for strong full-time candidates to the US or Singapore." | check: 
- k401 | "401k with a 4% match" | check: 
- sponsorship: yes | "Visa Sponsorship: We provide support for relocation and visas for strong full-time candidates to the US or Singapore." | check: ok
- citizenship: no basis=sponsorship | "Visa Sponsorship: We provide support for relocation and visas for strong full-time candidates to the US or Singapore." | check: ok
- relocation: yes | "Visa Sponsorship: We provide support for relocation and visas for strong full-time candidates to the US or Singapore." | check: ok

**64** · reloc · `ashby:numeral:7d07645c-3a62-4a07-880c-2e156affaefb` · Partner Alliance Manager, Emerging Technology
- years: 2 required | heading: required | "2+ years in partnerships, business development, or channel management, ideally with experience in venture capital, private equity, fintech, or B2B SaaS" | check: 
- equity | "Competitive salary and equity - you'll share directly in the company's success" | check: 
- k401 | "401(k) to help you build long-term financial security" | check: 
- relocation: yes | "Relocation assistance to NYC or SF (if needed)" | check: ok

**65** · reloc · `ashby:cobot:6c6995ec-6a29-46e9-b7c4-e02bc44c1950` · Robotics Data Collection Operator, Shift Lead - Seattle
- salary: 24-25 USD hour ote=false | "This full-time role is paid hourly at $24-$25/hr." | check: 
- relocation: no | "Please note: relocation assistance is not provided – applicants must already be located within commuting distance of Seattle, WA." | check: ok

**66** · reloc · `lever:skyways:6134d23f-4568-4e32-b064-f0f9348f1f43` · Senior Systems Engineer
- visa: citizens_only | "Due to U.S. government contract requirements, this role is limited to U.S. citizens, U.S. permanent residents, or candidates from specific countries authorized under applicable export control regulations." | check: 
- equity | "In addition to base salary, offers include stock options, so you own part of what you build." | check: 
- k401 | "Benefits include medical, dental, and vision coverage, paid time off, paid holidays, a 401k, and life insurance." | check: 
- citizenship: yes basis=stated | "Due to U.S. government contract requirements, this role is limited to U.S. citizens, U.S. permanent residents, or candidates from specific countries authorized under applicable export control regulations." | check: ok
- relocation: yes | "Relocation assistance is available for candidates moving to Austin." | check: ok

**67** · other · `ashby:glow:2c8f38b3-6d37-40dc-a495-36015b6b879c` · Technical Account Manager
- none | check: 

**68** · other · `greenhouse:goatgroup:4746520005` · Decision Center Associate
- k401 | "The hiring range for this position is below, plus benefits (401K, paid time off, dental, medical, vision, disability, life insurance options)." | check: 

**69** · other · `greenhouse:chime:8958893002` · Lead Technical Recruiter
- equity | "Full-time employees may also be eligible for bonus(es), competitive equity, and benefits." | check: 

**70** · other · `ashby:parallel-bio:4659ed7c-650b-4075-886b-4ff937a9c438` · Member of Technical Staff, Forward Deploy AI Engineer (Staff+ Level)
- pending: years (12) | "A single new drug takes about $2.6 billion and 12.5 years to develop, and most of that effort goes to candidates that were never going to work in people." | check: 

**71** · other · `ashby:ando:7de86b5b-cda4-4c3f-9d32-8defb3a1a191` · Sr. Product Designer
- equity | "Generous equity grant vested over 4 years" | check: 

**72** · other · `ashby:odys-aviation:7be8037b-19c3-49af-acb8-79edb78eafd1` · Facilities Technician
- none | check: 

**73** · other · `ashby:superpower:34c0bd75-e3d4-4b11-b052-9e350370cb9a` · Administrative Assistant & Office Operations Manager
- none | check: 

**74** · other · `greenhouse:netskope:7865634` · Director, Regional Sales
- none | check: 

**75** · other · `ashby:shelf:859d74f6-8ece-4e86-909b-bb174268ed29` · AI Project Manager / Deployment Strategist / CSM
- years: 5 required | heading: required | "5+ years in customer-facing B2B SaaS delivery, such as solutions consulting, implementation, professional services, technical customer success, or technical program management." | check: 

**76** · other · `ashby:paradigm:317566c7-807f-4e60-bb15-9395f4d8ed6d` · Receptionist
- none | check: 

**77** · other · `greenhouse:sirum:7747019003` · Partnership Manager, Chicago (Contract)
- years: 5 required | heading: none | "You have 5 to 14 years of experience in a primary healthcare setting (FQHC, safety-net clinic, hospital, public health)." | check: 
- salary: 35-45 USD hour ote=false | "Compensation: $35-45/hour, commensurate with experience" | check: 

## New-grad set: 40 postings (the rules WERE tuned on these; not a held-out measure)

**1** · hn · `50340113` · Charly | Sales / Account Executive GovTech | ONSITE Berlin, 
- none | check: 

**2** · hn · `50339294` · SwingVision | Berkeley, CA | Full time + Internships SwingVi
- none | check: 

**3** · hn · `50341895` · Odoo | Software Developer (Python / JavaScript) | Grand-Rosi
- none | check: 

**4** · hn · `50339641` · CNH | AI Engineer Intern | Tempe, AZ, USA | ON-SITE | Summer
- visa: no_sponsorship | "Visa sponsorship is not available." | check: 
- sponsorship: no | "Visa sponsorship is not available." | check: 

**5** · hn · `50013152` · vvd | Worldbuilding and storytelling platform (Remote / EU/N
- none | check: 

**6** · hn · `50349005` · Diffusion | All | SF Bay (Redwood City) | On site (office!),
- none | check: 

**7** · hn · `50342996` · Datadog | Software Engineers | ONSITE (Boston, Lisbon, Madri
- none | check: 

**8** · hn · `49962002` · SingleStore | Software Engineer, AI Platform | Full Time, Re
- none | check: 

**9** · hn · `50339013` · MixRank (YC S11) | Software Engineers | 100% Remote (Global)
- years: 0 required | heading: none | "Remote (Global), Full-Time We’re looking for remote junior engineers with 0–3 years of professional software experience and 5+ years of curiosity exploring computers, programming, and technical hobby projects." | check: 
- pending: years (5) | "Remote (Global), Full-Time We’re looking for remote junior engineers with 0–3 years of professional software experience and 5+ years of curiosity exploring computers, programming, and technical hobby projects." | check: 

**10** · hn · `50000038` · Superset (YC P26) | Founding Engineer, Founding Design Engin
- salary: 175000-225000 USD year ote=false | "$175K-$225K + 1.0-1.5% equity" | check: 
- equity | "$175K-$225K + 1.0-1.5% equity" | check: 

**11** · hn · `50356544` · Solution Street | Northern Virginia / Washington DC Metro Ar
- none | check: 

**12** · hn · `50339551` · Juro | AI Engineer (Agentic team) | London, UK | REMOTE (UK)
- salary: 115000-115000 GBP year ote=false | "£115k + equity Juro is an AI contract automation platform used by in-house legal and business teams." | check: 
- visa: sponsors | "For exceptional candidates we can sponsor a UK Skilled Worker visa, whether you're relocating or already in the UK." | check: 
- equity | "£115k + equity Juro is an AI contract automation platform used by in-house legal and business teams." | check: 
- sponsorship: yes | "For exceptional candidates we can sponsor a UK Skilled Worker visa, whether you're relocating or already in the UK." | check: 
- citizenship: no basis=sponsorship | "For exceptional candidates we can sponsor a UK Skilled Worker visa, whether you're relocating or already in the UK." | check: 

**13** · hn · `50342626` · CreativeLens | Founding Growth & Sales Lead | Remote (US) | 
- equity | "Compensation: base salary + commission + equity." | check: 

**14** · hn · `49923870` · Brilliant.org | Senior/Staff Software Engineer (Interactives
- salary: 180000-250000 USD year ote=false | "$180k-$250k" | check: 

**15** · hn · `49964254` · Greenzie | Robotics Software Engineer (Experienced, 3–6 yrs)
- pending: years (3) | "Robotics Software Engineer (Experienced, 3–6 yrs)" | check: 

**16** · hn · `49937360` · Software Engineer — Remote — US Only Kaveronix is looking fo
- years: 4 required | heading: none | "What we’re looking for: 4+ years of professional software engineering experience" | check: 
- salary: 80000-100000 USD year ote=false | "Compensation: $80,000–$100,000/year, depending on experience." | check: 

**17** · hn · `50340419` · Paramark | Software Engineer (L4) | San Francisco HYBRID (3 
- salary: 199000-249000 USD year ote=false | "$199K–$249K + equity Paramark helps Marketing teams optimize spend across all of their channels and programs." | check: 
- equity | "$199K–$249K + equity Paramark helps Marketing teams optimize spend across all of their channels and programs." | check: 
- pending: years (8) | "Looking for 8+ years, full-stack." | check: 

**18** · hn · `49923640` · Beacon AI | 3 days hybrid in San Carlos, CA | https://beacon
- years: 5 required | heading: none | "We’re hiring Senior/Lead Engineers with 5+ YOE who love solving complex problems." | check: 
- visa: citizens_only | "https://beaconai.co/careers Due to U.S. export control regulations, we can only hire U.S. Persons (U.S. citizens, Green Card holders, lawful permanent residents, or individuals granted asylum or refugee status)." | check: 
- citizenship: yes basis=stated | "https://beaconai.co/careers Due to U.S. export control regulations, we can only hire U.S. Persons (U.S. citizens, Green Card holders, lawful permanent residents, or individuals granted asylum or refugee status)." | check: 

**19** · hn · `49922899` · Mainmatter ( https://mainmatter.com/rust-consulting/ ) | REM
- years: 10 preferred | heading: none | "Excellent engineering skills, ideally 10+ years of professional experience" | check: 
- salary: 100000-140000 EUR year ote=false | "100–140k€ Mainmatter ( https://mainmatter.com ), the company behind EuroRust ( https://eurorust.eu ), is looking for an exceptional Rust engineering consultant to lead our team." | check: 

**20** · hn · `50339514` · Mastra | Founding Sales (Founding AE) | US Remote | Full-tim
- none | check: 

**21** · ats · `ashby:encord:fa922dac-6219-4379-be99-29c8ea59b813` · Commercial Associate
- years: 1 required | heading: required | "1–3 years of professional experience in a commercial, customer-facing, or high-performance role" | check: 
- equity | "Competitive salary, commission, and meaningful equity in a high-growth startup" | check: 

**22** · ats · `ashby:ramp:b39ceb08-a0a7-4f8b-a760-2fb88e209956` · Applied Scientist Intern
- k401 | "401(k), including employer match on contributions made while employed by Ramp" | check: 
- relocation: yes | "Relocation expense coverage to NYC or SF (if needed)" | check: 

**23** · ats · `ashby:flip:6672112f-096c-4e85-a1c9-abfcedf0d666` · Customer Success Intern (m/f/d)
- none | check: 

**24** · ats · `ashby:clearco:1caf6e10-704c-4480-94f1-df72f83fe42f` · Associate, FP&A
- years: 2 required | heading: none | "2-4 years of experience in FP&A, corporate finance, investment banking or public accounting, ideally at a lender or fintech" | check: 
- salary: 105000-115000 USD year ote=false | "Compensation Range: $105K–115$K" | check: 

**25** · ats · `ashby:pivotrobotics:5b7e7074-aace-4b9a-9db8-245c8ad66a69` · Robot Operator Internship (Part-Time)
- none | check: 

**26** · ats · `ashby:swarmaero:31565a0a-c55e-4d70-832d-8a4b5e5528ad` · Composite Engineering (M&P) Intern (Summer 2027)
- visa: citizens_only | "ITAR requirement" | check: 
- equity | "Meaningful equity in a high-growth defense technology company" | check: 
- k401 | "Medical, dental, vision, and 401k" | check: 
- citizenship: yes basis=stated | "ITAR requirement" | check: 

**27** · ats · `lever:waabi:480d9d41-33d0-429a-8883-7f9ec305a30f` · Safety Methodologies Internship/Co-op 2027
- salary: 40-52 USD hour ote=false | "The US hourly range for this role is: $40-$52 USD and the Canada hourly range for this role is: $41-$53 CAD in addition to competitive perks & benefits." | check: 

**28** · ats · `greenhouse:earli:4538764004` · Earli Talent Community
- none | check: 

**29** · ats · `ashby:runlayer:53cb00c4-9ff5-44fa-9631-154988894834` · Deployment Strategist
- years: 5 required | heading: required | "5+ years in a customer-facing technical role: Deployment Strategist, Technical Account Manager, Customer Success Engineer, Solutions Architect, professional services, or technology consulting" | check: 
- equity | "Competitive salary and equity — compensation that reflects your expertise and customer-facing responsibilities." | check: 

**30** · ats · `greenhouse:nex:5457814008` · Fitness Instructor, Digital Content
- salary: 35-35 USD hour ote=false | "Compensation: $35/hour, 20hr/week" | check: 

**31** · ats · `ashby:pocket:d4f2f5e9-d96b-489d-a641-227169d5b321` · Founding Account Executive
- years: 1 required | heading: required | "1+ years selling B2B software or hardware" | check: 
- equity | "Competitive base, commission on what you close, and equity" | check: 

**32** · ats · `greenhouse:oklo:6227574004` · Process Engineer
- salary: 80000-155000 USD year ote=false | "Salary: $80,000-$155,000" | check: 
- equity | "Oklo offers flexible time off, equity, competitive pay, 401k, health insurance, FSA, flexible work hours, and other benefits." | check: 
- k401 | "Oklo offers flexible time off, equity, competitive pay, 401k, health insurance, FSA, flexible work hours, and other benefits." | check: 

**33** · ats · `ashby:vectorsolutions:c2386911-c422-4500-b60b-d4fb82ca5e6a` · Commissions Operations Analyst
- years: 2 required | heading: required | "2–4 years of experience in commission operations, sales operations, revenue operations, finance, or a related field." | check: 
- k401 | "Matching 401(k) retirement plan" | check: 

**34** · ats · `ashby:engram:7862c3bb-3447-4e48-bdb1-2d3e97964c14` · Product Engineer
- none | check: 

**35** · ats · `ashby:sketchpro:303d4546-efcb-4d88-b43d-a6dd3205049a` · Member of Technical Staff (MTS)
- salary: 180000-300000 USD year ote=false | "Competitive compensation ($180k–$300k salary + competitive equity)" | check: 
- equity | "Competitive compensation ($180k–$300k salary + competitive equity)" | check: 

**36** · ats · `lever:velo3d:5cf23f51-bd8f-49a5-9548-74ab69d09381` · Business Development Account Manager (Northwest)
- salary: 120000-150000 USD year ote=false | "The starting base salary for this full-time position is between $120,000 and $150,000." | check: 
- visa: citizens_only | "Required: US Citizen or a Green Card holder (mandatory for ITAR)" | check: 
- equity | "In addition to a competitive base salary and a comprehensive benefits package, this position may be eligible for other forms of compensation such as participation in a bonus and equity program, as applicable." | check: 
- k401 | "Our team enjoys excellent benefits including healthcare coverage and 401(K) employer contributions." | check: 
- citizenship: yes basis=stated | "Required: US Citizen or a Green Card holder (mandatory for ITAR)" | check: 

**37** · ats · `ashby:primeintellect:297d925e-5a42-40bd-b02f-5c928d226f18` · Member of Technical Staff - GPU Infrastructure
- years: 3 required | heading: required | "3+ years hands-on experience with GPU clusters and HPC environments" | check: 
- salary: 150000-300000 USD year ote=false | "Cash compensation of $150-300k with significant equity incentives" | check: 
- visa: sponsors | "Full visa sponsorship and relocation support" | check: 
- equity | "Cash compensation of $150-300k with significant equity incentives" | check: 
- sponsorship: yes | "Full visa sponsorship and relocation support" | check: 
- citizenship: no basis=sponsorship | "Full visa sponsorship and relocation support" | check: 
- relocation: yes | "Full visa sponsorship and relocation support" | check: 

**38** · ats · `greenhouse:andesite:5226868007` · Regional Sales Manager, Commercial
- years: 10 required | heading: required | "10+ years of quota-carrying sales experience, ideally in cybersecurity, SaaS, or AI/ML solutions, with a track record of closing complex, high-value deals" | check: 
- salary: 175000-200000 USD year ote=false | "The base salary range for this role is $175,000–$200,000, with on-target earnings (OTE) of $350,000–$400,000 at a 50/50 base/commission split." | check: 
- equity | "This role is also eligible for our equity program." | check: 

**39** · ats · `greenhouse:bitmovin:8729522002` · Customer Technical Account Manager – OTT Cloud Streaming
- none | check: 

**40** · ats · `greenhouse:nabis:5921161004` · Senior Operations Manager
- years: 4 required | heading: required | "4+ years of experience within a warehouse or logistics setting" | check: 
- salary: 110000-110000 USD year ote=false | "Salary $110k depending on experience along with 401k" | check: 
- k401 | "Salary $110k depending on experience along with 401k" | check: 
