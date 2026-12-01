---
# Create with: hugo new writing/<group>/<slug>.md   (groups: docs, notes, writeups, or a new folder)
title: "{{ replace .File.ContentBaseName "-" " " | title }}"
description: ""   # 50 to 160 characters, shown in search results and link previews
date: {{ .Date }}
draft: true
weight: 10        # order inside its group in the sidebar; lower comes first
tags: []
---

