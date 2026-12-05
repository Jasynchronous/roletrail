# RoleTrail

A free, open-source job application tracker that keeps your search organized. Record opportunities, track interview stages, and see which applications need a follow-up.

Live site: [roletrail-jasynchronous.vercel.app](https://roletrail-jasynchronous.vercel.app).

**No account, paid API, database, or subscription is required.** RoleTrail uses plain HTML, CSS, and JavaScript.

## Features

- Track the company, role, job link, location, work arrangement, salary notes, contact, and next follow-up.
- Move applications through Wishlist, Applied, Interview, Offer, Rejected, and Withdrawn.
- Search, filter, and sort applications; focus on overdue follow-ups.
- See application, interview, offer, and follow-up counts.
- Save on your device automatically, export a JSON backup, restore a backup, or export CSV.
- Explore clearly fictional demo data before entering your own applications.
- Use a responsive interface with keyboard-accessible controls.

## Run locally

Install Node.js 22 or newer, download or clone this repository, then run:

```sh
npm start
```

Open http://127.0.0.1:4173. There are no dependencies to install. Use a local web server rather than opening the HTML file directly because the app uses JavaScript modules.

```sh
npm test
npm run check
```

## Your data

Applications are stored in this browser's local storage, under this website's origin. They are not uploaded to an application server, and the app does not include tracking scripts or analytics. The hosting provider still handles ordinary website requests.

Local storage is not encrypted or a cloud backup. Clearing browser/site data, using private browsing, changing devices, or moving to another website address may make saved records unavailable. Export JSON backups regularly and keep them somewhere safe. Importing a backup merges its records into the current list; matching IDs are updated only when the imported record is newer. CSV is useful for spreadsheets; JSON is the restorable backup format.

There is no automatic cloud sync, email sending, job scraping, or background reminder service. Follow-ups are shown inside the app when you open it. Avoid recording passwords, identity documents, or other secrets in notes.

## Deploy on GitHub Pages

All asset paths are relative, so the app works under a project path such as `/roletrail/`.

1. Push the files to the `main` branch of a public GitHub repository.
2. Open **Settings → Pages**.
3. Select **Deploy from a branch**, choose **main** and **/(root)**, then save.
4. Wait for the Pages deployment and open the URL shown by GitHub.

## Deploy on Vercel

Import this repository in Vercel. Choose the **Other** framework preset, no build or install command, and `.` as the output directory. The included `vercel.json` supplies these settings and security headers. No environment variables are required.

The hosted project is connected to this repository's `main` branch, so new pushes deploy automatically. Applications saved at another address remain in that address's browser storage; export a JSON backup there and import it on the live site to move them.

Vercel's Hobby plan is limited to personal, non-commercial use. Review the current [pricing](https://vercel.com/pricing) and [fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) before using the deployment commercially. The MIT software license does not replace your hosting provider's terms.

## Open source and commercial use

RoleTrail is released under the [MIT license](LICENSE). You may use, modify, redistribute, or sell copies, including commercial versions, while retaining the license and copyright notice. The core app remains available free in this repository.

Optional paid customization, branding, or setup services can support development. This repository includes no checkout, paid service, or promise of ongoing support. The software is supplied as-is under the license.

## Contributing

Open an issue describing the problem or improvement. For changes, keep the app dependency-free, preserve the local-data model, add meaningful tests for data behavior, and run the checks above.
