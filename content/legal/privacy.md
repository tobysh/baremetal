Last updated: {{lastUpdated}}

This policy explains what personal data {{entity}} collects when you use Baremetal, why we collect it, how long we keep it, and what rights you have. We have written it in plain English on purpose. Please also read our [Terms of Service](/terms) and [Cookie Policy](/cookies).

## Who we are

{{entity}} runs Baremetal, the site where you learn C, Rust, Go, x86-64 assembly and operating-system development. For the personal data described here, we are the controller. That means we decide why and how it is used.

- Address: {{address}}
- Contact: {{contactEmail}}

## Who can use Baremetal

You must be 16 or older to use Baremetal. If you are younger, you can only use it where local law allows it and a parent or guardian has given consent.

## The short version

- We only collect what we need to run the course, keep accounts safe, and, if you say yes, understand how the site is used.
- We do not sell your data, use advertising, or profile you.
- {{tutorShort}} Do not paste personal information into the tutor or into your code.
- You can export or delete your data yourself in [Settings](/settings).

## What we collect, why, and for how long

We rely on one of three legal reasons, called lawful bases, for each kind of data:

- **Contract**: we need the data to give you the service you signed up for.
- **Legitimate interest**: we need the data to keep Baremetal and accounts secure. We have weighed this against your rights.
- **Consent**: you choose whether to allow it, and you can take that choice back at any time.

| Data | Why we use it | Lawful basis | How long we keep it |
|---|---|---|---|
| Account: name, email, password, experience level, date and version of Terms you accepted, and when you accepted the security-lab rules | To give you an account | Contract | Until you delete your account |
| Two-factor authentication (optional, required for admins): authenticator secret and backup codes | To keep your account safe when you sign in | Contract; legitimate interest in security | Until you turn it off or delete your account |
| Sessions: a hashed session token, its creation and expiry times and your browser's user agent (shortened to 200 characters) | To keep you signed in and let you recognise your devices | Contract | 30 days, then automatically deleted |
| Pending two-factor sign-ins: a hashed one-time token, your account ID, the page you were going to and a count of code attempts | To finish signing you in after your password when two-factor authentication is on | Contract; legitimate interest in security | 10 minutes, then automatically deleted |
| Sign-in failure counters: keyed hashes of your IP address and email address, with a failure count and time | To slow down password guessing | Legitimate interest in security | About 1 hour after the last failure, plus the database expiry cleanup delay |
| Interactive shell sessions (where offered): a temporary session token held in server memory, tied to your account and used to run a short-lived isolated virtual machine; the terminal content is never logged or stored | To give you a practice shell | Contract | Until you close it or it times out; nothing is kept afterwards |
| Learning progress: code you write in exercises, whether you passed, number of attempts, how many hints you opened, whether you used the tutor before passing (to award the Unaided seal), which questions in theory lessons you have answered correctly and how many you answered wrongly while marking yourself certain (to bring your first review forward), timestamps | To track your progress through the course | Contract | Until you delete your account |
| XP history, achievements and review schedule: when each XP award, achievement and review happened, plus a log of each review answer (which lesson, whether it was right, how late it was, how long the gap was). A review event may be temporarily queued in its schedule record until the history write succeeds | To show your level, your achievements and the lessons due for review, and to tune when reviews come back | Contract | Until you delete your account |
| Learning rhythm: your weekly lesson goal and the time zone your browser reports | To work out your weeks (Monday to Sunday) and your weekly rhythm. You can change both in [Settings](/settings) | Contract | Until you delete your account |
| Public profile: username, level, XP, completed lessons, seals, achievements and your best weekly rhythm | To show your progress on the [leaderboard](/leaderboard) and your public profile page (/u/your-username). Visible to anyone unless you hide your profile with the toggle in [Settings](/settings) | Contract | Until you delete your account or hide your profile |
| AI tutor daily spend totals | To enforce per-account and site-wide tutor allowances | Legitimate interest in controlling service costs | 60 days |
| AI tutor accounting reservations (tutor_reservations): account ID, scope keys, maximum reserved cost, settlement status and times. These records contain no conversation or code and are included in your export and deleted with your account | To recover interrupted accounting without granting duplicate refunds or losing charges | Legitimate interest in controlling service costs | Settled records expire after 60 days; unresolved records remain until accounting is recovered, then follow the same expiry |
| AI tutor usage log (tutor_usage): lesson, token counts, estimated cost, whether the reply was reused and its kind, with the time. New records carry a keyed one-way hash of your account ID (not the ID, name or email), so they are included in your data export and deleted with your account. Records written before this was added have no identifier, cannot be linked to you, and are not exported or deleted individually; they expire on the 180-day schedule | To manage tutor costs | Legitimate interest in controlling service costs | 180 days |
| AI tutor conversations | To answer your questions | Contract | Until you clear them or delete your account |
| Code you run | To compile and run your code | Contract | Deleted straight after the run (only code saved as progress is kept) |
| Security logs (auth_events) | To spot and stop attacks on accounts | Legitimate interest | 90 days from each entry. Deleting your account does not remove them earlier: entries that name your account or email are kept until their 90 days are up, then expire automatically |
| Lesson problem reports (lesson_reports): the lesson, its revision, a one-way hash of your code (not the code), the note you write, up to 2,000 characters of the output you were looking at, your account ID if you are signed in, and the time. They are included in your data export and deleted with your account | To fix broken or unclear lessons | Legitimate interest in keeping the lessons correct | 1 year |
| Administrator action log | To keep a record of who locked, banned, deleted or helped an account | Legitimate interest in security and accountability | 1 year |
| Rate limiting counters | To slow down abuse | Legitimate interest | Up to 24 hours, plus the database expiry cleanup delay |
| Password breach check | To check new passwords against known data breaches | Legitimate interest | See the password section below |
| Email verification tokens | To confirm ownership of your email address | Contract; legitimate interest in security | 24 hours or until used |
| Queued account emails: encrypted address, subject and body | To deliver verification, reset and security notifications and retry failures | Contract; legitimate interest in security | Until delivered, or at most 7 days |
| Password reset emails | To send you a reset link | Contract | Each reset link expires after 30 minutes and works only once |
| Analytics (only if you say yes) | To understand how pages are used | Consent | 180 days |

## How the main parts work

### AI tutor

Your messages and the tutor's replies are stored in your account. When you ask the tutor something, the current lesson, your current code, and the output from your last run are used to write the reply.

{{tutorProcessing}}

To keep the tutor fast and its costs down, we may reuse an earlier reply instead of generating a new one, in three cases, always for the first question in a conversation: (1) the same lesson, question, code and output as an earlier one; (2) a general question about a concept (for example "what is a pointer?"), which we answer without your code or output, so the reply can be shared with other learners on the same lesson; (3) a generic request such as "I'm stuck" or "what does this error mean" with the same failing output and the same shape of code as an earlier one (comments, spacing and variable names are ignored). Saved replies are stored under a one-way fingerprint and are not linked to your account. A reply that was written while looking at your code is not saved for others if it repeats names or comments from your code. For general questions we also keep the question text (lowercased, without punctuation) with the reply and a count of how often it was reused; popular entries are visible to administrators and are kept for 90 days, other entries for 30 days. We also log how many words ("tokens") each tutor reply used, whether it came from a saved reply, and which kind, with the lesson and time, for 180 days, so we can manage costs; new records are tied to your account only through a keyed one-way hash, so they are exported and deleted with your account, while older records carry no identity. To enforce daily spending limits we keep a running total of the estimated cost of your tutor use per day, tied to your account, for 60 days.

Do not paste personal information into the tutor or your code. Tutor replies can also be wrong, so read our [Terms of Service](/terms) before you rely on them.

### Running code

Code you run is compiled and executed in an isolated sandbox on our server. The sandbox is deleted straight after the run. The only code we keep on the server is the code you save as progress. Your browser can also keep a recovery draft until an account save succeeds; see the [Cookie Notice](/cookies).

### Passwords and the breach check

We store your password only as a salted scrypt hash. We never store it in readable form.

When you choose a password, we check it against the Have I Been Pwned "Pwned Passwords" service. We use k-anonymity for this. We send only the first 5 characters of a SHA-1 hash of the password. Your password and its full hash never leave our server.

### Public profile

If you choose a username, Baremetal shows your username, level, XP, completed lessons, the seals you have earned, your achievements and your best weekly rhythm on the [leaderboard](/leaderboard) and on your profile page at /u/your-username. Anyone can see these pages, including people who are not signed in. We do not show your name, email or the code you write. You can hide your profile at any time with the profile toggle in [Settings](/settings). When it is hidden, your profile page is not available and you no longer appear on the leaderboard.

### Security logs and rate limits

Security logs record failed sign-in attempts, lockouts, password resets, and two-factor events. Each entry includes your IP address, the email address entered, your browser's user agent, and the time. We use these logs to protect accounts from attacks.

Rate limits count requests by IP address or account for periods up to 24 hours. Rate-limit counter keys (runs, hints, tutor, analytics, sign-in, CAPTCHA and password-reset requests) use a keyed hash of the IP address; authentication security logs still retain IP addresses for 90 days. Console warnings use keyed hashes of emails and IPs. This slows down people who try to abuse the site.

### Administrator actions

Administrators can find your account, send you a password reset or verification email, sign you out of every device, lock your account for a period, ban it, or delete it. Each of these is recorded with the administrator, the time, your account's internal ID and an optional short note, and kept for one year; the record is not linked to your name or email address once the account is deleted. When an account is locked or banned we keep that status, and any note, with the account until it is lifted or the account is deleted. Administrators cannot see your password. Accounts created by an administrator are not usable until the person confirms their email, chooses a password and accepts the Terms.

### Analytics (only with consent)

Analytics is off unless you say yes in the cookie banner. You can change your choice at any time in [Settings](/settings) or with the "Cookie settings" link in the footer.

If you say yes, we record:

- the page path you visit
- the domain of the website that referred you, if there is one
- your device type (mobile or desktop)
- a visitor ID

The visitor ID is a one-way hash of your IP address, your browser user agent, and a random salt. A new random salt is made every day and deleted two days later, so nobody (including us) can recompute an old ID or test a guessed IP address against it. Because of this, we cannot follow a visitor from one day to the next, and we never store your raw IP address for analytics.

Analytics is first-party and runs on our own servers. We do not use third-party analytics or advertising, and we do not sell data or profile you. Analytics does not use cookies or local storage. See our [Cookie Policy](/cookies) for more.

## Who we share data with

{{tutorSharing}}- **Our email delivery provider**: sends verification, password reset and account security emails to your address.
- **Have I Been Pwned**: receives only the first 5 characters of a password hash, as described above. It never receives your password.

We do not sell your data.

## Your rights

Under the UK GDPR and the EU GDPR, you have the right to:

- access the personal data we hold about you
- correct data that is wrong
- have your data erased
- restrict how we use your data
- get your data in a portable format
- object to processing based on legitimate interest
- withdraw your consent at any time, for example for analytics
- not be subject to decisions made only by automated means. We do not make any decisions like this.
- complain to a supervisory authority. In the UK this is the Information Commissioner's Office at [ico.org.uk](https://ico.org.uk). In the EU, you can complain to your local authority.

### Do it yourself

In [Settings](/settings), you can export all of your data as JSON. You can also delete your account there.

### Ask us

For any other request, email {{contactEmail}}. We will answer within one month.

## Keeping your data safe

- Data travels over encrypted connections. We use HTTPS in production.
- Passwords and session tokens are stored as hashes.
- Code runs in a sandbox.
- Two-factor authentication is available, and it is required for admins.
- Rate limiting slows down attacks.

No online service is perfectly safe. Please use a strong, unique password and turn on two-factor authentication.

## Changes to this policy

We may update this policy. If a change is important, we will tell you by email or in the app.

## Contact

{{entity}}, {{address}}, {{contactEmail}}
