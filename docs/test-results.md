# API Test Results

Target: `http://a82f13bfbf.execute-api.localhost.floci.io:4566`  
Run at: 2026-11-28T21:34:29.032Z  
Result: **82 passed, 0 failed**

| Test ID | Service | Scenario | Expected | Actual | Pass/Fail |
|---|---|---|---|---|---|
| T01 | Integrated / API Gateway | GET /api/health on the deployed API | 200; runtime lambda | 200; {"status":"ok","service":"staff-availability-service","environment":"production","runtime"... | Pass |
| S01 | Staff & Availability | Login without Turnstile token | 403; BOT_CHECK_FAILED | 403; BOT_CHECK_FAILED: Bot check token is missing. Please complete the check. | Pass |
| S02 | Staff & Availability | Login with an empty Turnstile token | 403; BOT_CHECK_FAILED | 403; BOT_CHECK_FAILED: Bot check token is missing. Please complete the check. | Pass |
| S03 | Staff & Availability | Login with wrong password | 401; INVALID_CREDENTIALS | 401; INVALID_CREDENTIALS: Email or password is incorrect. | Pass |
| S04 | Staff & Availability | Login with invalid email format | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: A valid email address is required. | Pass |
| S05 | Staff & Availability | Manager logs in | 200; token + role manager | 200; {"token":"<hidden>","expiresAt":"2026-11-29T05:34:26.256Z","user":{"userId":"eb587463-8ff5... | Pass |
| S06 | Staff & Availability | Request without a token | 401; UNAUTHORIZED | 401; UNAUTHORIZED: Please log in first. | Pass |
| S07 | Staff & Availability | Staff user tries manager-only GET /api/employees | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| S08 | Staff & Availability | Create job role with invalid name "C" | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Job role name must be 2-30 letters (spaces allowed). | Pass |
| S09 | Staff & Availability | Create job role (valid) | 201; role returned | 201; {"name":"Barista wdevz","minHeadcount":1,"createdAt":"2026-11-28T21:34:26.629Z"} | Pass |
| S10 | Staff & Availability | Create the same job role again | 400; VALIDATION_ERROR (duplicate) | 400; VALIDATION_ERROR: A job role with this name already exists. | Pass |
| S11 | Staff & Availability | Update minimum headcount of unknown role | 404; JOB_ROLE_NOT_FOUND | 404; JOB_ROLE_NOT_FOUND: Job role not found. | Pass |
| S12 | Staff & Availability | Update minimum headcount with -1 | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Minimum headcount must be a whole number between 0 and 50. | Pass |
| S13 | Staff & Availability | Create employee without email | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: A valid email address is required. | Pass |
| S14 | Staff & Availability | Create employee with unknown job role | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Unknown job role: Pilot. | Pass |
| S15 | Staff & Availability | Create employee (valid) | 201; employee returned without password | 201; {"userId":"fd3244b4-a0bc-482b-96ba-9561be39e7be","name":"Nour Test","email":"nourmx0xhcar@... | Pass |
| S16 | Staff & Availability | Create employee with an email that exists | 400; VALIDATION_ERROR (duplicate email) | 400; VALIDATION_ERROR: An employee with this email already exists. | Pass |
| S17 | Staff & Availability | Search employees by job role | 200; only the new employee | 200; [{"userId":"fd3244b4-a0bc-482b-96ba-9561be39e7be","name":"Nour Test","email":"nourmx0xhcar... | Pass |
| S18 | Staff & Availability | Edit employee that does not exist | 404; EMPLOYEE_NOT_FOUND | 404; EMPLOYEE_NOT_FOUND: Employee not found. | Pass |
| S19 | Staff & Availability | Edit employee (valid, add Cashier) | 200; jobRoles updated | 200; {"userId":"fd3244b4-a0bc-482b-96ba-9561be39e7be","name":"Nour Test","email":"nourmx0xhcar@... | Pass |
| S20 | Staff & Availability | Save availability with overlapping slots | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Two time slots on Mon overlap. | Pass |
| S21 | Staff & Availability | Save availability with invalid time 25:00 | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Times must use the HH:MM format, for example 09:00. | Pass |
| S22 | Staff & Availability | Save availability (valid) | 200; slots saved | 200; {"userId":"fd3244b4-a0bc-482b-96ba-9561be39e7be","slots":[{"day":"Mon","start":"08:00","en... | Pass |
| S23 | Staff & Availability | Coverage analysis with from > to | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: from and to must be whole hours between 0 and 23, with from before to. | Pass |
| S24 | Staff & Availability | Coverage analysis 08-22 | 200; gaps found + Laila listed without availability | 200; {"fromHour":8,"toHour":22,"roles":[{"name":"Barista wdevz","minHeadcount":1},{"name":"Cash... | Pass |
| S25 | Staff & Availability | Delete a job role that employees still use | 400; ROLE_IN_USE | 400; ROLE_IN_USE: Remove this job role from all employees before deleting it. | Pass |
| H01 | Shift Scheduling | Create shift in the past | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: A shift cannot be created in the past. | Pass |
| H02 | Shift Scheduling | Create shift that ends before it starts | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: The end time must be after the start time (shifts cannot go past midnight). | Pass |
| H03 | Shift Scheduling | Create shift needing an unknown job role | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Unknown job role: Pilot. | Pass |
| H04 | Shift Scheduling | Create shift without Content-Type JSON | 415; UNSUPPORTED_MEDIA_TYPE | 415; UNSUPPORTED_MEDIA_TYPE: Content-Type must be application/json. | Pass |
| H05 | Shift Scheduling | Create shift Mon 09:00-17:00 (2 Cashier, 1 Supervisor) | 201; status Scheduled | 201; {"shiftId":"3582dcf7-49bb-46fb-bfaa-5aea4d6383a6","date":"2026-12-07","startTime":"09:00",... | Pass |
| H06 | Shift Scheduling | Staff user tries to create a shift | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| H07 | Shift Scheduling | Assign Omar as Cashier (available, has role) | 201; assignment created | 201; {"assignmentId":"cc3d094e-31ab-4561-a72e-5b713655b351","shiftId":"3582dcf7-49bb-46fb-bfaa-... | Pass |
| H08 | Shift Scheduling | Assign Laila (no availability submitted) | 400; ASSIGNMENT_NOT_ALLOWED (not available) | 400; ASSIGNMENT_NOT_ALLOWED: Laila Hassan is not available on 2026-12-07 from 09:00 to 17:00. | Pass |
| H09 | Shift Scheduling | Assign Omar again to the same shift | 400; ASSIGNMENT_NOT_ALLOWED (already assigned) | 400; ASSIGNMENT_NOT_ALLOWED: Omar Khaled is already assigned to this shift. | Pass |
| H10 | Shift Scheduling | Assign Nour as Supervisor (does not have the role) | 400; ASSIGNMENT_NOT_ALLOWED (missing job role) | 400; ASSIGNMENT_NOT_ALLOWED: Nour Test does not have the job role Supervisor. | Pass |
| H11 | Shift Scheduling | Assign an employee that does not exist | 404; EMPLOYEE_NOT_FOUND | 404; EMPLOYEE_NOT_FOUND: Employee not found. | Pass |
| H12 | Shift Scheduling | Assign to a shift that does not exist | 404; SHIFT_NOT_FOUND | 404; SHIFT_NOT_FOUND: Shift not found. | Pass |
| H13 | Shift Scheduling | Assign Omar to an overlapping shift (Mon 12:00-16:00) | 400; ASSIGNMENT_NOT_ALLOWED (overlap blocked) | 400; ASSIGNMENT_NOT_ALLOWED: Omar Khaled already works 09:00-17:00 on 2026-12-07. | Pass |
| H14 | Shift Scheduling | Change the time of a shift that has staff | 400; SHIFT_HAS_STAFF | 400; SHIFT_HAS_STAFF: Unassign the staff before changing the date or time of this shift. | Pass |
| H15 | Shift Scheduling | Edit requirements of a shift (add 1 Stock) | 200; requirements updated | 200; {"shiftId":"3582dcf7-49bb-46fb-bfaa-5aea4d6383a6","date":"2026-12-07","startTime":"09:00",... | Pass |
| H16 | Shift Scheduling | Cancel a shift that does not exist | 404; SHIFT_NOT_FOUND | 404; SHIFT_NOT_FOUND: Shift not found. | Pass |
| H17 | Shift Scheduling | Cancel the overlapping shift | 200; status Cancelled | 200; {"shiftId":"c8fd9460-9ae5-4df4-a41d-f6cba63247e3","date":"2026-12-07","startTime":"12:00",... | Pass |
| H18 | Shift Scheduling | Weekly schedule (manager) | 200; shift shows Cashier 1 of 2 assigned | 200; {"weekStart":"2026-12-07","weekEnd":"2026-12-13","shifts":[{"shiftId":"3582dcf7-49bb-46fb-... | Pass |
| H19 | Shift Scheduling | Weekly schedule with invalid date | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: weekStart must be a date in the format YYYY-MM-DD. | Pass |
| H20 | Shift Scheduling | Omar views his own shifts | 200; contains the Monday shift | 200; {"weekStart":"2026-12-07","weekEnd":"2026-12-13","shifts":[{"assignmentId":"cc3d094e-31ab-... | Pass |
| H21 | Shift Scheduling | Staff user tries to view the full schedule | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| H22 | Staff & Availability | Delete Omar while he has an upcoming shift (cross-service rule) | 400; EMPLOYEE_HAS_SHIFTS | 400; EMPLOYEE_HAS_SHIFTS: This employee still has 1 upcoming shift(s). Unassign them first. | Pass |
| W01 | Shift Swap & Coverage | Flag uncovered shifts for the test week | 200; Monday shift short: Cashier, Supervisor, Stock | 200; {"weekStart":"2026-12-07","weekEnd":"2026-12-13","totalShifts":1,"uncoveredCount":1,"uncov... | Pass |
| W02 | Shift Swap & Coverage | Request swap without colleagueShiftId | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: colleagueShiftId is required | Pass |
| W03 | Shift Swap & Coverage | Sara offers Omar's Monday shift as if it were hers | 409; SWAP_NOT_ALLOWED (not assigned) | 409; SWAP_NOT_ALLOWED: Sara Ahmed is not assigned to 2026-12-07 09:00-17:00 | Pass |
| W04 | Shift Swap & Coverage | Request a swap with yourself | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: You cannot swap with yourself | Pass |
| W05 | Shift Swap & Coverage | Request a swap for a shift that does not exist | 404; SHIFT_NOT_FOUND | 404; SHIFT_NOT_FOUND: Shift no-such-shift not found | Pass |
| W06 | Shift Swap & Coverage | Omar loads Sara's shifts for the swap form | 200; Sara's Tuesday shift listed | 200; {"colleagueId":"a874bfdc-fcb0-43f4-9201-c16a1487898c","name":"Sara Ahmed","weekStart":"202... | Pass |
| W07 | Shift Swap & Coverage | Omar offers his Monday shift for Sara's Tuesday shift | 201; status PENDING | 201; {"swapId":"swap_b54f4b65-394e-4cff-8c0c-db2723283805","requesterId":"921d2c87-5ddd-456b-9d... | Pass |
| W08 | Shift Swap & Coverage | Second request using Omar's Monday shift while the first is open | 409; SWAP_ALREADY_OPEN | 409; SWAP_ALREADY_OPEN: There is already an open swap request for one of these shifts | Pass |
| W09 | Shift Swap & Coverage | Manager approves before Sara has accepted | 409; INVALID_STATUS | 409; INVALID_STATUS: Only accepted requests can be reviewed, this one is PENDING | Pass |
| W10 | Shift Swap & Coverage | Laila answers a request that was not sent to her | 403; FORBIDDEN | 403; FORBIDDEN: Only the colleague who was asked can respond | Pass |
| W11 | Shift Swap & Coverage | Sara answers with an invalid decision "MAYBE" | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: decision must be ACCEPT or DECLINE | Pass |
| W12 | Shift Swap & Coverage | Sara accepts the request | 200; status ACCEPTED | 200; {"swapId":"swap_b54f4b65-394e-4cff-8c0c-db2723283805","requesterId":"921d2c87-5ddd-456b-9d... | Pass |
| W13 | Shift Swap & Coverage | Staff user tries to approve as manager | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| W14 | Shift Swap & Coverage | Manager lists accepted requests | 200; contains the swap | 200; [{"swapId":"swap_b54f4b65-394e-4cff-8c0c-db2723283805","requesterId":"921d2c87-5ddd-456b-9... | Pass |
| W15 | Shift Swap & Coverage | Manager approves the swap | 200; rules checked again, status APPROVED | 200; {"swapId":"swap_b54f4b65-394e-4cff-8c0c-db2723283805","requesterId":"921d2c87-5ddd-456b-9d... | Pass |
| W16 | Integrated / API Gateway | Schedule updated: Sara now has the Monday shift | 200; Monday shift in Sara's list | 200; {"weekStart":"2026-12-07","weekEnd":"2026-12-13","shifts":[{"assignmentId":"cc3d094e-31ab-... | Pass |
| W17 | Integrated / API Gateway | Schedule updated: Omar now has Sara's Tuesday shift | 200; Tuesday shift in Omar's list, Monday gone | 200; {"weekStart":"2026-12-07","weekEnd":"2026-12-13","shifts":[{"assignmentId":"e51a9959-1a68-... | Pass |
| W18 | Shift Swap & Coverage | Approve the same request a second time | 409; INVALID_STATUS | 409; INVALID_STATUS: Only accepted requests can be reviewed, this one is APPROVED | Pass |
| W19 | Shift Swap & Coverage | Respond to a swap that does not exist | 404; SWAP_NOT_FOUND | 404; SWAP_NOT_FOUND: Swap request not found | Pass |
| W20 | Shift Swap & Coverage | List swaps with an invalid status filter | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: status must be one of PENDING, ACCEPTED, APPROVED, DECLINED, REJECTED, WITHDRAWN | Pass |
| W21 | Shift Swap & Coverage | Requester withdraws a new pending request | 200; status WITHDRAWN | 200; {"swapId":"swap_551f278c-b0d2-4722-9fd4-9449924f6364","requesterId":"a874bfdc-fcb0-43f4-92... | Pass |
| W22 | Shift Swap & Coverage | Colleague declines a request | 200; status DECLINED | 200; {"swapId":"swap_5959c00b-d267-459c-bd36-324e97c42afc","requesterId":"a874bfdc-fcb0-43f4-92... | Pass |
| W23 | Shift Swap & Coverage | Uncovered shifts after the swap | 200; same missing positions as W01 (an exchange keeps the staff per role) | 200; {"weekStart":"2026-12-07","weekEnd":"2026-12-13","totalShifts":2,"uncoveredCount":1,"uncov... | Pass |
| G01 | Integrated / API Gateway | Unknown method/route DELETE /api/shifts | 404; stopped by API Gateway or ROUTE_NOT_FOUND | 404; {"message":"Not Found"} | Pass |
| G02 | Integrated / API Gateway | Malformed JSON body (trailing comma) | 400; VALIDATION_ERROR: body is not valid JSON | 400; VALIDATION_ERROR: Request body is not valid JSON. | Pass |
| G03 | Integrated / API Gateway | CORS preflight from our website origin | 204; Access-Control-Allow-Origin: http://localhost:4566 | 204;  | Pass |
| G04 | Integrated / API Gateway | CORS preflight from another origin (evil.example) | no Access-Control-Allow-Origin header | 204; Access-Control-Allow-Origin: (none) | Pass |
| H23 | Shift Scheduling | Unassign an assignment that is not on this shift | 404; ASSIGNMENT_NOT_FOUND | 404; ASSIGNMENT_NOT_FOUND: Assignment not found on this shift. | Pass |
| H24 | Shift Scheduling | Unassign Nour from the shift | 200; employee removed from the shift | 200; {"message":"Employee removed from the shift."} | Pass |
| S26 | Staff & Availability | Manager tries to delete their own account | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: You cannot delete your own account. | Pass |
| S27 | Staff & Availability | Delete employee Nour (no upcoming shifts now) | 200; employee removed | 200; {"message":"Nour Test was removed."} | Pass |
| S28 | Staff & Availability | Delete job role that nobody uses any more | 200; job role deleted | 200; {"message":"Job role Barista wdevz deleted."} | Pass |
| S29 | Staff & Availability | Deleted employee cannot use the old token | 401; UNAUTHORIZED | 401; UNAUTHORIZED: This account no longer exists. | Pass |
| G05 | Staff & Availability | Logout, then use the old token | 401; UNAUTHORIZED | 401; UNAUTHORIZED: Your session has expired. Please log in again. | Pass |
