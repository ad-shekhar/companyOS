# 📖 CompanyOS: Simply Explained

Welcome to the layman-friendly guide for CompanyOS. This document explains what CompanyOS is, what it does, and how all its parts work together behind the scenes—using simple, everyday language.

---

## 🌟 What is CompanyOS?

Imagine a large factory where machines occasionally break down. In a normal factory, when an alarm goes off, a human engineer has to wake up, look at manuals, log into different systems, figure out what went wrong, and then fix it.

**CompanyOS is like an automated helper for those engineers.** 
It behaves like a smart, digital co-pilot that:
1. **Notices** when an alarm goes off.
2. **Researches** past cases to see if this has happened before.
3. **Gathers** clues from other office systems (like chat channels, code check-ins, and server charts).
4. **Suggests** a clean recipe to fix the problem.
5. **Waits for your permission** before touching anything, and then applies the fix and checks if the machine is happy again.

---

## 🩺 The Five-Step Assembly Line (The Flow)

CompanyOS doesn't just run around randomly. It processes every alarm through a strict 5-step assembly line (called a **State Graph**). 

Think of this like a patient walking into an emergency clinic:

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│  1. Monitor  ├─────►│ 2. Research  ├─────►│3. Enrichment │
│(Receptionist)│      │(Medical Recs)│      │ (Lab Tests)  │
└──────────────┘      └──────────────┘      └──────────────┘
                                                   │
                                                   ▼
                      ┌──────────────┐      ┌──────────────┐
                      │    5. Fix    │◄─────┤ 4. Synthesis │
                      │  (Surgeon)   │      │   (Doctor)   │
                      └──────────────┘      └──────────────┘
```

1. **Step 1: The Monitor (The Receptionist)**:
   * **What it does**: Listens for alarms. When a system yells "Database connection full!", the Monitor takes down the basic info: severity level, service name, and time.
2. **Step 2: The Research Agent (The Medical Records Clerk)**:
   * **What it does**: Looks through historical archives. It queries the system's memory database to find out: *“Did we have this exact database alarm last month? How did we fix it then? Are there any standard operating guidebooks for this?”*
3. **Step 3: The Enrichment Agent (The Lab Tech)**:
   * **What it does**: Gathers surrounding clues. It talks to all other integrated systems:
     * *GitHub*: *“Did someone just push new code changes that might have broken this?”*
     * *Jira*: *“Are there open support tickets complaining about this?”*
     * *Slack*: *“What are developers chatting about in the ops channel right now?”*
     * *Prometheus & Datadog*: *“Get me charts showing CPU and memory logs for the last 15 minutes.”*
4. **Step 4: The Synthesis Agent (The Doctor)**:
   * **What it does**: Reads all the clues and diagnoses the root cause. It uses an AI model (like Google Gemini) to compile a neat summary:
     * *Why it broke (Root Cause Analysis)*
     * *How to fix it (Remediation Plan)*
     * *How confident it is (Confidence Score)*
5. **Step 5: The Executor Agent (The Surgeon)**:
   * **What it does**: Applies the remedy. It holds the tools to restart services or modify settings. 
   * **Safety Rule**: It is **not** allowed to do anything until you click **"Approve"** on the screen. Once you say yes, it runs the fix, monitors the logs to verify recovery, and closes the ticket.

---

## ⚙️ The Components: Under the Hood

### 1. The Playbook Registry (YAML Files)
Instead of writing new software code for every different type of issue, CompanyOS uses simple blueprint text files (called **YAML** configurations). 
* Think of these like **instruction manuals** for different jobs. 
* We have an `incident-response.yaml` manual for fixing server crashes, and a `cost-optimization.yaml` manual for cleaning up unused resources to save money. If we want a new compliance auditor workflow, we just write a new text manual, and the engine loads it automatically.

### 2. The Multi-Tier Memory (How the Brain Remembers)
CompanyOS has a "dual-brain" storage system:

* **The Ledger Brain (SQLite Database)**:
  * This is like a **structured spreadsheet** (`companyos.db`). It records simple lists: who is logged in, the active alarm logs, and the history of human decisions. Every time a human clicks "Approve" or "Reject", it logs: *“Operator X rejected proposed Fix Y at 3:15 PM.”*
* **The Vibe & Semantic Brain (Qdrant Vector Database)**:
  * Traditional search matches exact keywords. Vector search matches **meanings and vibes**. If an alarm says *"Database exhausted"* and a past alarm says *"Database run out of connections"*, the Vibe Brain knows they mean the same thing, even though the words are different.

---

## 🚫 The Negative Learning Loop (Learning from Mistakes)

One of the smartest features of CompanyOS is that it **learns when it is wrong**.

If the AI suggests a fix (e.g., *"Let's restart the database server"*), and the human engineer looks at it and clicks **"No, skip this fix"**:
1. CompanyOS asks the engineer: *"Why are you rejecting this?"*
2. The engineer types: *"The database isn't the bottleneck, our database is healthy; the cache layer is what timed out."*
3. CompanyOS immediately saves this rejection feedback as a **negative memory** in the Qdrant database.
4. Next time a similar alarm triggers, the Research Agent pulls up this negative memory. It passes a warning to the Synthesis Agent: 
   > *"WARNING: Last time this happened, the operator rejected a database restart because the cache layer was the actual culprit. Do not suggest a database restart; try something else."*

This ensures the AI never recommends a bad fix twice.

---

## 🌳 The Relationship Map (The Property Graph)

A system is not just a list of names; everything is connected. To help the AI understand these connections, CompanyOS keeps a simple **Family Tree (Property Graph)** in SQLite:

* **Nodes (The Entities)**: Services, Databases, Teams, and Developers.
* **Edges (The Connections)**: 
  * `user-profile-service` $\to$ *DEPENDS_ON* $\to$ `profile-db`
  * `billing-service` $\to$ *OWNS* $\to$ `Billing Team`
  * `Alex Rivera` $\to$ *MEMBER_OF* $\to$ `Platform Team`

When an alert triggers, the system runs a **2-hop search** (like asking: *“Who are my neighbors, and who are my neighbors' neighbors?”*).
* It immediately hands the AI a map: *"You are triaging the User Profile Service. It depends on the Profile DB, it is owned by the Platform Team, and Sarah Chen is the developer on that team."*
* This gives the AI immediate, rich structural understanding without needing complex external setup.

---

## 💻 The Control Dashboard (Frontend UI)

This is the website (`http://localhost:3000`) where human operators hang out:
* **Dashboard Grids**: Shows active alarms, color-coded by urgency (Critical, High, Medium).
* **Integrations Control**: A control room showing connections to GitHub, Slack, Jira, Prometheus, and Datadog. You can click "Test Connection" to make sure the pipes are clean.
* **Triage Room**: The specific page for an alarm. You see the AI's diagnosis on the left, the live charts and Slack chats on the right, and the big green/red decision buttons at the bottom.
