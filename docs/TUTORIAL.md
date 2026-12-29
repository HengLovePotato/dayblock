# Tutorial: plan your first day with Dayblock

In about ten minutes you will create an account, add tasks, put a meeting on tomorrow, let Dayblock
plan around it, run a block with the timer and see what Dayblock learns from it.

## 1. Start the app

```bash
docker compose up --build
```

Open <http://localhost:8080>. (Without Docker, follow [Run locally](HOW-TO.md#run-dayblock-locally-without-docker).)

## 2. Create an account

Choose **Create an account**, enter your name, email, a password of at least 8 characters and your
time zone. The time zone decides what "today" and "now" mean, so pick the one you live in.

## 3. Add two tasks

You land on **Tasks** with the new-task form open. Add:

- "Write the launch post", estimate **60m**, priority High.
- "Reply to emails", estimate **30m**.

Each task shows what Dayblock expects it to take and how much still needs planning. With no history
yet the expectation equals your estimate.

## 4. Put a meeting on tomorrow

Go to **Day**, press **›** to move to tomorrow, then **Add block** → **Event**: "Design review",
09:30–10:00. Events are fixed: Dayblock never moves them.

## 5. Plan my day

Press **Plan tomorrow**. The preview places your tasks in the free time, earliest first, keeping a
short buffer around the meeting. Untick **Split long tasks across gaps** to keep each task in one
piece and see the plan change. Press **Add blocks** to put them on the timeline.

## 6. Run a block today

Press **Today**, then **Add block** → **Task**, pick "Reply to emails" and any free time. Select the
block and press **Start**: a banner shows the running timer. When you are done, press **Finish**,
adjust the minutes if needed, tick **The task is finished** and log it.

## 7. Running late

If your morning slips, press **Running late** on today's view. Dayblock shows which blocks move and
which no longer fit before the end of your working day. Nothing changes until you press
**Move blocks**; bumped blocks are skipped and their tasks come back the next time you plan.

## 8. Review and insights

Open **Review** to see follow-through, where the time went, how your estimates compared and what
carries over, with a button to plan the leftovers tomorrow. After three finished tasks, **Insights**
starts showing how long your work really takes per area, and "Plan my day" scales future estimates
by it.

## Where next

- Change working hours, buffer and block lengths in **Settings**, and add areas such as Deep work
  or Admin so Dayblock can learn each one separately.
- Read [ARCHITECTURE.md](ARCHITECTURE.md) to see how planning and reflow decide.
