---
id: no-file-context
name: Missing File Context
group: prompt-quality
severity: medium
scope: requests
requiresIdeContext: true
version: 1
tags: [prompt, context, files]
thresholds:
  maxNoContextRate: 0.7
  minSample: 10
---

# Description
Detects requests that have no file references, meaning the assistant cannot see the relevant code context.

# When Triggered
{{pct}} of requests have no file references. Assistants give better answers with file context.

# How to Improve
Reference relevant files explicitly, or keep the files being discussed open/attached so the assistant can use them as context.

# Examples
"{{message}}..."

# Detection Logic
```detect
scan: requests
match: referencedFiles.length == 0 AND editedFiles.length == 0
aggregate: ratio
check: ratio > thresholds.maxNoContextRate AND count > thresholds.minSample
examples: "{{messageText | clip:80}}"
```
