# SmartRecon, explained like you're 8

## The story

### The problem
Imagine you own a **piggy bank shop**. People give you their money to hold safely for a little while — for example, when Mommy is buying a house, she gives you $10,000 to keep until the seller is ready.

But you don't have just one piggy bank. You have **hundreds** of them, one for each person. And you have to remember exactly whose money is in which piggy bank.

Every month, the **government inspector** comes and asks:
> "Show me. Does the money in your real bank equal the money in your notebook? And does it match what you owe each person?"

If even $1 is missing, you get in **big trouble**.

### How people do it today
They count everything by hand. In a notebook. Every month. It takes days. If they make a mistake, they might not find it for weeks.

### What our app does
Our app is like a **super-smart helper** that does all the counting for you — **every single day** instead of once a month.

It says:
- "You have $10,000 in the bank ✓"
- "Your notebook says you owe $10,000 to people ✓"
- "Everything matches! Green light 👍"

Or:
- "Uh oh. Your bank has $9,500 but your notebook says $10,000. Something is missing!"

---

## Where does the AI come in?

Here's the fun part.

When the numbers don't match, the app doesn't just say "something is wrong." That's not helpful. It goes and asks a **super-smart robot friend named Claude**:

> "Hey Claude, my bank has $9,500 and my notebook says $10,000. Why?"

Claude thinks about it and answers back:
> "Probably because your bank charged you a $500 fee for a wire transfer last week and you forgot to write it down."

Then the app tells you:
> "Bad news: you're missing $500. Good news: Claude thinks it's just a bank fee. Go check your bank fees!"

**That's it. That's the AI part.**

---

## What does the code look like?

Think of Claude as a **magic pen pal**. To send Claude a letter, we need:

**A magic address** (the API key — like Claude's phone number):
```
ANTHROPIC_API_KEY=sk-ant-...
```

**Paper to write on** (the SDK — the "envelope"):
```javascript
const Anthropic = require('@anthropic-ai/sdk');
```

**The letter itself** (the prompt):
```
Dear Claude,
My trial balance is $10,000.
My reconciled bank is $9,500.
The difference is $500.
Why?

Write me back with one short answer.
```

**Wait for the reply** (the API call):
```javascript
const response = await client.messages.create({ ... });
```

**Read Claude's answer** and show it to the user. Done!

The whole conversation happens in about 2 seconds.

---

## The kid version, all together

> "There's a boring job (counting piggy banks) that used to take days. Our app does it in seconds, every day. And when something doesn't add up, it asks a smart robot friend to explain what probably went wrong. That's it."

---

## Simple picture

```
   You                    App                    Claude (robot)
    |                      |                         |
    | Numbers don't match  |                         |
    |--------------------->|                         |
    |                      |  Hey, why don't these   |
    |                      |  numbers match?         |
    |                      |------------------------>|
    |                      |                         |
    |                      |  Probably a bank fee.   |
    |                      |<------------------------|
    |                      |                         |
    |  "It's a bank fee!"  |                         |
    |<---------------------|                         |
```

---

## The three magic words to remember

1. **Counting** — the app counts money in bank vs money in notebook
2. **Matching** — checks if they match
3. **Asking** — if they don't match, ask the robot friend why

That's the whole product. Everything else is just fancy plumbing.
