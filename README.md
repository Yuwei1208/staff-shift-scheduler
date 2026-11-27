# Staff Shift Scheduler

Managers build weekly shift rosters with job-role requirements. Employees view their shifts, set their availability and swap shifts with colleagues. The system flags shifts that are short of staff.

## Project layout

```
docs/api-contract.pdf        how the three services talk to each other
services/
  staff-service/             port 3001
  scheduling-service/        port 3002
  swap-service/              port 3003
frontend/
  index.html                 home page
  css/style.css              shared styles
  js/config.js               service URLs
  js/api.js                  api() helper for calling the services
  js/layout.js               header, navigation, showMessage()
  js/nav.js                  navigation links
  js/<service>/              page scripts of each service
  pages/<service>/           pages of each service
  pages/template.html        starting point for a new page
scripts/                     setup, run everything, serve the frontend
```

Each service starts with the same structure:

```
src/app.js                   Express app, JSON errors, CORS, /health
src/routes/index.js          routes of the service
src/errors.js                throw new HttpError(status, message)
src/db/dynamo.js             DynamoDB client for Floci
src/config.js                settings from .env
src/server.js                runs the service locally
src/lambda.js                runs the same app on Lambda
```

## First run

1. Install Node.js 20 or newer and Docker Desktop.
2. Start Floci once: `docker run -d --name floci -p 4566:4566 -v /var/run/docker.sock:/var/run/docker.sock floci/floci:latest`. Later, `docker start floci`.
3. In the project folder run `npm run setup`. It installs every service and creates each `.env` from `.env.example`.
4. Run `npm run dev`. It starts the three services and the frontend at http://localhost:8080.

All three services must use the same `JWT_SECRET` in their `.env`. Never commit `.env`.

## Shared helpers

Backend:

- Add routes in `src/routes/index.js` (or more files under `src/routes`).
- Throw `new HttpError(404, 'Shift not found')` for errors. The app turns it into `{ "message": "..." }` with that status code.
- Follow the paths, fields and status codes in `docs/api-contract.pdf`.

Frontend:

- Copy `pages/template.html` into `pages/<service>/`, then point its last script tag to your file in `js/<service>/`.
- Call a service with `await api('staff' | 'scheduling' | 'swap', '/path', { method, body })`. If a login token is stored in `localStorage` under `token`, `api()` sends it as `Authorization: Bearer <token>`.
- Show results or errors with `showMessage(text, 'success' | 'error')`. Use `escapeHtml()` for text that comes from the server.
- Add your links to your own list in `js/nav.js`, for example `{ label: 'My shifts', href: 'pages/scheduling/my-shifts.html' }`.

Login, tokens and role checks are not part of the shared code. They belong to the Staff & Availability service.

## Git workflow

- Work on your own branch, for example `git switch -c <name>/<service>`.
- Commit small, clear steps and push your branch.
- When a feature works, open a pull request into `main`.
