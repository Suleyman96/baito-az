# Codes over WhatsApp

For two things only: setting a new password with a phone number, and confirming that a number belongs to its account. No other message is sent over WhatsApp.

## How it works

1. The site opens WhatsApp with a ready message to our number.
2. The person sends it. Meta reports it to `/api/whatsapp`.
3. We answer with a six-digit code. The person types it on the site.

WhatsApp hides the number of a person with a username, unless they and our number were in touch within 30 days. Then our answer is WhatsApp's button to share the number, and the code follows once it is pressed. A contact card sent in any other way is ignored, and the code always goes to the number itself, so sharing somebody else's number shows nobody a code.

The code only goes to the WhatsApp of a number of the account, so nobody gets a code for somebody else's.

**It is free** because the person writes first. Meta doesn't charge for the first 1,000 such answers a month. The site stops at 900 a month and writes this to the log.

## Rules

- A code works once, for 10 minutes and 5 tries. A new one replaces it. The database keeps only a keyed hash.
- One number gets at most 5 codes an hour and 10 a day.
- An account with an email **and** a number that was never confirmed resets its password only by email: a mistyped number would otherwise open the account to a stranger. Admins always use email.
- A changed number has to be confirmed again.
- Confirming is never forced. Someone who gets no code goes on without it.
- Numbers and texts are never logged.

## Which number

An account has a contact number, always from Azerbaijan, and may have a separate **WhatsApp number** from any country (`User.whatsappPhone`). People can sign up and log in with either, and an account needs at least one of them or an email.

- Codes confirm the WhatsApp number when there is one, or else the contact number.
- Changing it needs the current password. A number belongs to one account only, as either of the two.
- It is private. "Show it to everyone on my profile" copies it to the public link (`User.whatsapp`), off by default.
- Without an email, a WhatsApp number that was never confirmed resets the password only when it is the account's sole contact.
- Numbers from abroad get at most 300 of the 900 answers a month, so they can't use up everyone's.

## Known limits

- WhatsApp writes some numbers differently from how people do (Mexico, Argentina, older ones in Brazil). Such a person hears that there is no account with this number.

- After someone shared a hidden number, the code comes with Azerbaijani words, whatever language they began in: Meta sends the number alone.
- Meta asks *mobile apps* that offer codes over WhatsApp to use its paid authentication messages. It doesn't mention websites, so this could be read differently one day.
- The mobile app has no such page yet.

## Setting it up

Needs a phone number that can receive an SMS or a call and is not used in WhatsApp, and the app in [Meta for Developers](https://developers.facebook.com/apps).

1. In the Meta app → WhatsApp, add the number and confirm it. Note its **Phone number ID**.
2. In Meta Business settings → System users, make a user and a token for it with only `whatsapp_business_messaging` and `whatsapp_business_management`. Give the user the app, and full access to **both** the WhatsApp account and the Messaging account of the number: Meta lists them separately, and only full access can send.
3. Add these to the Vercel project (Production), and deploy:

   | Variable | Value |
   |---|---|
   | `WHATSAPP_NUMBER` | The number, digits only |
   | `WHATSAPP_PHONE_NUMBER_ID` | From step 1 |
   | `WHATSAPP_TOKEN` | From step 2, as a sensitive value |
   | `WHATSAPP_APP_SECRET` | Meta app → Settings → Basic, as a sensitive value |
   | `WHATSAPP_VERIFY_TOKEN` | `openssl rand -hex 16`, as a sensitive value |

   If one is missing, or the last has fewer than 16 characters, the site doesn't offer WhatsApp.
4. In the Meta app → WhatsApp → Configuration, set the callback address `https://<domain>/api/whatsapp` and the same verify token. Subscribe to **messages** only.
5. Where the app lists the number, turn on **Subscribe webhooks** for its account.
6. Give the app the address of our privacy policy (App settings → Basic), then publish it. Until then Meta sends only test reports, and real messages never reach the site.
7. Try it with a real phone: confirm a number, then reset a password.

If no code comes, look for `/api/whatsapp` in the Vercel logs:

- **Error 10**: the message came, but the system user may not answer it. Check step 2, the Messaging account first.
- **Nothing at all**: Meta didn't report the message. Check steps 4 to 6. A number over its limit leaves no line either.

To switch it off, delete `WHATSAPP_TOKEN` and deploy again.
