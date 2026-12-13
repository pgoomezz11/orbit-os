# Presentation script (under 3 minutes · English B1–B2)

*Speak over your own screen. The numbers are the real ones at reference date 1 Dec 2026. Check them on the live site before recording.*

**0:00–0:25 · Business and problem** — *Command Center*
"This is ORBIT OS, the CRM of ORBIT, a company that sells AI courses, networking events and digital tools. The problem: the same person buys a course with one email, goes to an event with only a phone number, and pays for a tool with another email. Three systems, three different people. ORBIT could not say who its real customers are."

**0:25–0:55 · One customer, three sources** — *Identity Lab → live example → Customer 360*
"Here is one real record from the database. Rocío appears in Academy with email and phone, in Connect with only her phone, and in Tools with only her email. ORBIT OS gives her one permanent ID. On her profile I see one timeline from all three systems, the raw rows exactly as they arrived, and the rule that linked each row."

**0:55–1:30 · The identity rule (say it from memory)**
"The rule has five passes, strongest first. One: same email, same person. Two: no email, same phone. Three: same phone but a different email. We merge and flag it, but only if the name also matches. If the names are different, like a family sharing a phone, it goes to review. Four: same name and city but nothing in common. We never merge on a name; it goes to a review queue. Five: no match, a new contact. Of 670 rows we get 310 people, with zero wrong merges against our ground truth."

**1:30–2:00 · Live segment and consent** — *Segment Studio, Segment B*
"Segments are rules, not lists. This one is customers silent for nine months: 97 match, but only 47 can be emailed. Consent is applied on the server, and there is no checkbox to switch it off. I save it, reopen it, and it is recalculated. The export has exactly 47 rows, with only ID, name and email."

**2:00–2:25 · Journey** — *Journey Studio*
"The Second Purchase Journey starts 30 days after a first purchase. About 10% go to a stable control group that receives nothing, so we can measure real lift. Nothing is sent, and no result is invented: it says 'not yet measured'."

**2:25–2:45 · Orbit Universe**
"Every line here is a real interaction. Customers between divisions are our cross-selling story: 81 people use two or more divisions."

**2:45–2:55 · One quality number and the business value** — *Data Quality*
"One number: 46% of contacts cannot be reached on any channel. So ORBIT's next investment is not another campaign but collecting emails and consent. One person, one ID, and every number traces back to the data."
