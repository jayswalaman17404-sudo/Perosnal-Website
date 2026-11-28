# Aman Jayswal: Field Notebook website

The site is a hand-made field notebook with six coloured tabs: Hello, Journey, Projects, About me, Guestbook and Contact.

## What's in this folder

| File | What it is |
|---|---|
| `index.html` | The whole site |
| `images/` | Role photos and logos |
| `og.jpg` | The picture shown when someone shares the link |
| `api/likes.js` | Stores the like count |
| `api/guestbook.js` | Stores guestbook notes |

## Put it on Vercel

1. On GitHub, create a repository (for example `amanjayswal`) and upload **everything in this folder**, keeping the `images` and `api` folders. If you already deployed the earlier village version, replace its files with these.
2. On vercel.com choose **Add New → Project**, import the repository and press **Deploy**. There is no build step.
3. **Turn on shared likes and the guestbook:** in the Vercel project open **Storage → Create Database → Upstash for Redis** (free plan), connect it to the project, then **Deployments → ⋯ → Redeploy**.

Until step 3, likes and notes stay on each visitor's own device.

## If your address isn't amanjayswal.vercel.app

In `index.html`, find the `og:image` line near the top and replace `amanjayswal.vercel.app` with your address.

## Removing a guestbook note

In Vercel open **Storage → your database → Open in Upstash → Data Browser**, open the key `kad:notes` and delete the note.

## Deep links

Each page has its own address, for example `/#journey`, `/#projects` or `/#contact`.
