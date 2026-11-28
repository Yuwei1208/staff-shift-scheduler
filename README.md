# Staff Shift Scheduler

Introduction to Cloud Computing (25CSCI37H), Group 12.

A web application that helps a manager plan the weekly work schedule and helps staff keep track of it.
Staff submit their availability, the manager creates shifts with role requirements and assigns staff,
and staff can ask a colleague to take a shift (colleague accepts, manager approves, the schedule updates automatically).

| Service | Owner | Lambda function | Tables |
|---|---|---|---|
| Staff & Availability | Felopateer Hany (242155) | `staff-availability-service` | SchedulerUsers, SchedulerSessions, SchedulerJobRoles, SchedulerAvailability |
| Shift Scheduling | Abdelrahman Ayman (241995) | `shift-scheduling-service` | SchedulerShifts, SchedulerAssignments |
| Shift Swap & Coverage | Yuwei Zhang (242904) | `shift-swap-service` | SchedulerSwapRequests |

**Stack:** HTML, CSS, JavaScript (frontend) · Node.js + Express 5 (backend) · Amazon DynamoDB · AWS Lambda ·
Amazon API Gateway (HTTP API) · Amazon S3 · IAM · CloudWatch Logs · all on **Floci** (local AWS) ·
external API: **Cloudflare Turnstile** (bot check on login).

## Repository structure

```
staff-shift-scheduler/
├── frontend/                 website (uploaded to S3)
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── config.js         API address + Turnstile site key
│       ├── app.js            shared: API helper, login, tabs
│       ├── staff.js          Staff & Availability screens   (Felopateer)
│       ├── shifts.js         Shift Scheduling screens       (Abdelrahman)
│       └── swaps.js          Shift Swap & Coverage screens  (Yuwei)
├── backend/                  Express REST API (runs on PC and on Lambda)
│   ├── app.js                builds the Express app (CORS, logging, JSON, errors)
│   ├── server.js             runs all services on your PC (npm run dev)
│   ├── lambda-staff.js       Lambda entry: Staff & Availability service
│   ├── lambda-shifts.js      Lambda entry: Shift Scheduling service
│   ├── lambda-swaps.js       Lambda entry: Shift Swap & Coverage service
│   ├── db.js                 DynamoDB client + table names
│   ├── routes/               method + path -> controller
│   ├── controllers/          validation + HTTP responses
│   ├── services/             DynamoDB operations + business rules
│   ├── middleware/           auth.js (login/roles), turnstile.js (external API)
│   ├── utils/                http.js, time.js
│   ├── scripts/seed.js       first manager, demo staff, job roles
│   ├── requests.http         REST Client requests
│   └── .env.example          setting names (copy to .env)
├── infra/                    Floci deployment (Git Bash scripts)
│   ├── floci/docker-compose.yml
│   ├── iam/                  trust policy + one least-privilege policy per service
│   ├── 1-create-tables.sh … 5-deploy-frontend.sh, deploy-all.sh, vars.sh, reset.sh, collect-evidence.sh
├── tests/api-tests.js        80 API tests (all services + end-to-end)
├── docs/                     final report, test results, diagrams
└── evidence/                 screenshots and Floci resource listings
```

## Run on Floci (the deployed version)

Requirements: Docker Desktop (Engine running), Git Bash, Node.js 20+, AWS CLI with the `floci` profile
(see the Quick Installation Guide). Open Git Bash **in the project folder**:

```bash
docker compose -f infra/floci/docker-compose.yml up -d     # start Floci on :4566
cp backend/.env.example backend/.env                        # then set the two SEED_* passwords
bash infra/deploy-all.sh                                    # tables, IAM, Lambdas, API Gateway, seed, S3
```

Open **http://localhost:4566/shift-scheduler-web/index.html** (use `localhost`, not 127.0.0.1).
The header must show **API online: lambda (production)**.

Demo accounts (passwords are the `SEED_*` values in `backend/.env`):
`manager@shiftscheduler.com` (manager), `sara@shiftscheduler.com`, `omar@shiftscheduler.com`, `laila@shiftscheduler.com` (staff).

| Task | Command |
|---|---|
| Show the API address | `source infra/vars.sh` |
| Redeploy after a backend change | `bash infra/3-deploy-lambdas.sh` |
| Re-upload the website | `bash infra/5-deploy-frontend.sh` then Ctrl + F5 |
| Run all API tests | `source infra/vars.sh && node tests/api-tests.js $API_URL` |
| Read the logs of a service | `aws logs tail /aws/lambda/shift-swap-service --since 10m` |
| Save evidence of all resources | `bash infra/collect-evidence.sh` |
| Delete everything and start again | `bash infra/reset.sh` |
| Stop Floci (data is kept) | `docker compose -f infra/floci/docker-compose.yml down` |

## Run on your PC (development)

```bash
cd backend && npm install && npm run dev      # API on http://localhost:3000 (data still in DynamoDB on Floci)
cd frontend && npm install && npm start       # website on http://localhost:8080
```

## Branching and merging

* `main` always holds the working, deployed version. Nobody commits to `main` directly.
* Each student works on their own feature branch for their service:
  `feature/staff-availability` (Felopateer), `feature/shift-scheduling` (Abdelrahman), `feature/shift-swap` (Yuwei).
* Shared files (`app.js`, `db.js`, `frontend/index.html`, `frontend/js/app.js`, `infra/`) are changed in small
  pull requests that the other two members review.
* A branch is merged into `main` with a pull request only after `node tests/api-tests.js` passes on Floci.

## Secrets

`backend/.env` (Turnstile secret key, seed passwords) is listed in `.gitignore` and is never committed.
The deploy script copies the values into the Lambda environment variables. `backend/.env.example` lists the names only.
