# Jansen Jekk Tesnado — Portfolio

Personal portfolio for systems development, business analytics, and UI/UX work.
The site pairs an interactive profile with project case studies and guided
previews of RankTrack, the PRESTIGE Portal, COMET, and Notus Regalia.

Built with Next.js App Router, TypeScript, GSAP, and CSS Modules. The contact
form submits to a server route that stores inquiries in Supabase.

## Run locally

Use Node.js 20.9 or later and npm.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). To check the project:

```bash
npm run lint
npm run build
```

## Routes

| Route | Content |
| --- | --- |
| `/` | Intro, Manila time, and an interactive map |
| `/about` | Background, skills, experience, résumé, and CV |
| `/work` | Project browser and guided previews |
| `/work/[slug]` | Individual project case studies |
| `/contact` | Inquiry form and direct contact channels |
| `/privacy` | Privacy policy |

## Set up contact submissions

1. Enable the Supabase Data API in the Portfolio project and apply the
   [contact submissions migration](supabase/migrations/20261125022946_create_contact_submissions.sql).
2. Set the following variables in `.env.local` and in the deployment environment.
   Keep the secret on the server.

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | The Portfolio project's API URL |
   | `SUPABASE_SECRET_KEY` | The Portfolio project's secret API key |

3. Submit a test inquiry and check **Table Editor → contact_submissions** in
   Supabase. The table denies access to anonymous and signed-in Data API roles.
   The server route can insert submissions.

The rest of the site runs without Supabase credentials. The form keeps entered
values when delivery fails so visitors can retry.

## Update content and assets

- Edit `src/content/site.ts`, `src/content/resume.ts`, and
  `src/content/projects.ts` to update the profile and case studies. Guided
  preview steps are in `src/content/tours.ts`.
- Run `npm run capture` to refresh the Work previews. The script uses Google
  Chrome and the public project pages. Pass a project slug to refresh one project.
- Run `npm run map` to rebuild the map from Natural Earth boundaries and AWS
  Terrain Tiles. The script requires a network connection.
- Run `npm run portrait -- /path/to/photo.png` to regenerate the hero portrait.
  This requires macOS 14 or later with Xcode command-line tools, plus Python
  with NumPy, SciPy, scikit-image, and Pillow.
