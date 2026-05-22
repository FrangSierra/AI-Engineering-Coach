---
id: no-skills
name: No Skills Usage
group: tool-mastery
severity: low
scope: requests
requiresIdeContext: true
version: 1
tags: [tools, skills, domain]
thresholds:
  minReqs: 50
---

# Description
Detects when no requests use assistant skills, missing out on specialized domain knowledge.

# When Triggered
No requests use assistant skills. Skills provide specialized domain knowledge beyond general coding.

# How to Improve
Explore available skills in your IDE. Skills can help with specific frameworks, cloud providers, and development workflows.

# Examples
Skills extend assistants with domain expertise
Check your active tool's skill or extension mechanism for available skills

# Detection Logic
```detect
scan: requests
match: skillsUsed.length == 0
aggregate: count
check: count == total AND total > thresholds.minReqs
```
