# API Test Results

Target: `http://a5812909db.execute-api.localhost.floci.io:4566`  
Run at: 2026-11-28T16:07:40.196Z  
Result: **80 passed, 0 failed**

| Test ID | Service | Scenario | Expected | Actual | Pass/Fail |
|---|---|---|---|---|---|
| T01 | Integrated / API Gateway | GET /api/health on the deployed API | 200; runtime lambda | 200; {"status":"ok","service":"staff-availability-service","environment":"production","runtime"... | Pass |
| S01 | Staff & Availability | Login without Turnstile token | 403; BOT_CHECK_FAILED | 403; BOT_CHECK_FAILED: Bot check token is missing. Please complete the check. | Pass |
| S02 | Staff & Availability | Login with an empty Turnstile token | 403; BOT_CHECK_FAILED | 403; BOT_CHECK_FAILED: Bot check token is missing. Please complete the check. | Pass |
| S03 | Staff & Availability | Login with wrong password | 401; INVALID_CREDENTIALS | 401; INVALID_CREDENTIALS: Email or password is incorrect. | Pass |
| S04 | Staff & Availability | Login with invalid email format | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: A valid email address is required. | Pass |
| S05 | Staff & Availability | Manager logs in | 200; token + role manager | 200; {"token":"<hidden>","expiresAt":"2026-11-29T00:07:36.842Z","user":{"userId":"8447f524-4fd8... | Pass |
| S06 | Staff & Availability | Request without a token | 401; UNAUTHORIZED | 401; UNAUTHORIZED: Please log in first. | Pass |
| S07 | Staff & Availability | Staff user tries manager-only GET /api/employees | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| S08 | Staff & Availability | Create job role with invalid name "C" | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Job role name must be 2-30 letters (spaces allowed). | Pass |
| S09 | Staff & Availability | Create job role (valid) | 201; role returned | 201; {"name":"Barista tuoku","minHeadcount":1,"createdAt":"2026-11-28T16:07:37.379Z"} | Pass |
| S10 | Staff & Availability | Create the same job role again | 400; VALIDATION_ERROR (duplicate) | 400; VALIDATION_ERROR: A job role with this name already exists. | Pass |
| S11 | Staff & Availability | Update minimum headcount of unknown role | 404; JOB_ROLE_NOT_FOUND | 404; JOB_ROLE_NOT_FOUND: Job role not found. | Pass |
| S12 | Staff & Availability | Update minimum headcount with -1 | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Minimum headcount must be a whole number between 0 and 50. | Pass |
| S13 | Staff & Availability | Create employee without email | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: A valid email address is required. | Pass |
| S14 | Staff & Availability | Create employee with unknown job role | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Unknown job role: Pilot. | Pass |
| S15 | Staff & Availability | Create employee (valid) | 201; employee returned without password | 201; {"userId":"139942b9-39bd-4f07-b04f-0f3ea570506b","name":"Nour Test","email":"nourmx0lszzc@... | Pass |
| S16 | Staff & Availability | Create employee with an email that exists | 400; VALIDATION_ERROR (duplicate email) | 400; VALIDATION_ERROR: An employee with this email already exists. | Pass |
| S17 | Staff & Availability | Search employees by job role | 200; only the new employee | 200; [{"userId":"139942b9-39bd-4f07-b04f-0f3ea570506b","name":"Nour Test","email":"nourmx0lszzc... | Pass |
| S18 | Staff & Availability | Edit employee that does not exist | 404; EMPLOYEE_NOT_FOUND | 404; EMPLOYEE_NOT_FOUND: Employee not found. | Pass |
| S19 | Staff & Availability | Edit employee (valid, add Cashier) | 200; jobRoles updated | 200; {"userId":"139942b9-39bd-4f07-b04f-0f3ea570506b","name":"Nour Test","email":"nourmx0lszzc@... | Pass |
| S20 | Staff & Availability | Save availability with overlapping slots | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Two time slots on Mon overlap. | Pass |
| S21 | Staff & Availability | Save availability with invalid time 25:00 | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Times must use the HH:MM format, for example 09:00. | Pass |
| S22 | Staff & Availability | Save availability (valid) | 200; slots saved | 200; {"userId":"139942b9-39bd-4f07-b04f-0f3ea570506b","slots":[{"day":"Mon","start":"08:00","en... | Pass |
| S23 | Staff & Availability | Coverage analysis with from > to | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: from and to must be whole hours between 0 and 23, with from before to. | Pass |
| S24 | Staff & Availability | Coverage analysis 08-22 | 200; gaps found + Laila listed without availability | 200; {"fromHour":8,"toHour":22,"roles":[{"name":"Barista tuoku","minHeadcount":1},{"name":"Cash... | Pass |
| S25 | Staff & Availability | Delete a job role that employees still use | 400; ROLE_IN_USE | 400; ROLE_IN_USE: Remove this job role from all employees before deleting it. | Pass |
| H01 | Shift Scheduling | Create shift in the past | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: A shift cannot be created in the past. | Pass |
| H02 | Shift Scheduling | Create shift that ends before it starts | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: The end time must be after the start time (shifts cannot go past midnight). | Pass |
| H03 | Shift Scheduling | Create shift needing an unknown job role | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Unknown job role: Pilot. | Pass |
| H04 | Shift Scheduling | Create shift without Content-Type JSON | 415; UNSUPPORTED_MEDIA_TYPE | 415; UNSUPPORTED_MEDIA_TYPE: Content-Type must be application/json. | Pass |
| H05 | Shift Scheduling | Create shift Mon 09:00-17:00 (2 Cashier, 1 Supervisor) | 201; status Scheduled | 201; {"shiftId":"6b136592-89f0-4c6b-9955-eaa70050e7c6","date":"2026-12-28","startTime":"09:00",... | Pass |
| H06 | Shift Scheduling | Staff user tries to create a shift | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| H07 | Shift Scheduling | Assign Omar as Cashier (available, has role) | 201; assignment created | 201; {"assignmentId":"af44b296-6f3c-47a0-81e2-8ad599d17a56","shiftId":"6b136592-89f0-4c6b-9955-... | Pass |
| H08 | Shift Scheduling | Assign Laila (no availability submitted) | 400; ASSIGNMENT_NOT_ALLOWED (not available) | 400; ASSIGNMENT_NOT_ALLOWED: Laila Hassan is not available on 2026-12-28 from 09:00 to 17:00. | Pass |
| H09 | Shift Scheduling | Assign Omar again to the same shift | 400; ASSIGNMENT_NOT_ALLOWED (already assigned) | 400; ASSIGNMENT_NOT_ALLOWED: Omar Khaled is already assigned to this shift. | Pass |
| H10 | Shift Scheduling | Assign Nour as Supervisor (does not have the role) | 400; ASSIGNMENT_NOT_ALLOWED (missing job role) | 400; ASSIGNMENT_NOT_ALLOWED: Nour Test does not have the job role Supervisor. | Pass |
| H11 | Shift Scheduling | Assign an employee that does not exist | 404; EMPLOYEE_NOT_FOUND | 404; EMPLOYEE_NOT_FOUND: Employee not found. | Pass |
| H12 | Shift Scheduling | Assign to a shift that does not exist | 404; SHIFT_NOT_FOUND | 404; SHIFT_NOT_FOUND: Shift not found. | Pass |
| H13 | Shift Scheduling | Assign Omar to an overlapping shift (Mon 12:00-16:00) | 400; ASSIGNMENT_NOT_ALLOWED (overlap blocked) | 400; ASSIGNMENT_NOT_ALLOWED: Omar Khaled already works 09:00-17:00 on 2026-12-28. | Pass |
| H14 | Shift Scheduling | Change the time of a shift that has staff | 400; SHIFT_HAS_STAFF | 400; SHIFT_HAS_STAFF: Unassign the staff before changing the date or time of this shift. | Pass |
| H15 | Shift Scheduling | Edit requirements of a shift (add 1 Stock) | 200; requirements updated | 200; {"shiftId":"6b136592-89f0-4c6b-9955-eaa70050e7c6","date":"2026-12-28","startTime":"09:00",... | Pass |
| H16 | Shift Scheduling | Cancel a shift that does not exist | 404; SHIFT_NOT_FOUND | 404; SHIFT_NOT_FOUND: Shift not found. | Pass |
| H17 | Shift Scheduling | Cancel the overlapping shift | 200; status Cancelled | 200; {"shiftId":"8f5fffe5-421d-45b3-a694-769a04fbd01d","date":"2026-12-28","startTime":"12:00",... | Pass |
| H18 | Shift Scheduling | Weekly schedule (manager) | 200; shift shows Cashier 1 of 2 assigned | 200; {"weekStart":"2026-12-28","weekEnd":"2027-01-03","shifts":[{"shiftId":"6b136592-89f0-4c6b-... | Pass |
| H19 | Shift Scheduling | Weekly schedule with invalid date | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: weekStart must be a date in the format YYYY-MM-DD. | Pass |
| H20 | Shift Scheduling | Omar views his own shifts | 200; contains the Monday shift | 200; {"weekStart":"2026-12-28","weekEnd":"2027-01-03","shifts":[{"assignmentId":"af44b296-6f3c-... | Pass |
| H21 | Shift Scheduling | Staff user tries to view the full schedule | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| H22 | Staff & Availability | Delete Omar while he has an upcoming shift (cross-service rule) | 400; EMPLOYEE_HAS_SHIFTS | 400; EMPLOYEE_HAS_SHIFTS: This employee still has 1 upcoming shift(s). Unassign them first. | Pass |
| W01 | Shift Swap & Coverage | Flag uncovered shifts for the test week | 200; Monday shift short: Cashier, Supervisor, Stock | 200; {"weekStart":"2026-12-28","weekEnd":"2027-01-03","totalShifts":1,"uncoveredShifts":1,"miss... | Pass |
| W02 | Shift Swap & Coverage | Request swap with missing colleague | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Choose one of your shifts and a colleague. | Pass |
| W03 | Shift Swap & Coverage | Sara requests a swap of Omar's shift | 403; FORBIDDEN (not her shift) | 403; FORBIDDEN: You can only swap your own shifts. | Pass |
| W04 | Shift Swap & Coverage | Request swap to Laila (not available) | 400; SWAP_NOT_ALLOWED | 400; SWAP_NOT_ALLOWED: Laila Hassan is not available on 2026-12-28 from 09:00 to 17:00. | Pass |
| W05 | Shift Swap & Coverage | Request swap of an assignment that does not exist | 404; ASSIGNMENT_NOT_FOUND | 404; ASSIGNMENT_NOT_FOUND: Shift assignment not found. | Pass |
| W06 | Shift Swap & Coverage | Omar asks Sara to take his shift | 201; status PendingColleague | 201; {"swapId":"36559c46-440a-4011-bf56-8df81f19ebe8","assignmentId":"af44b296-6f3c-47a0-81e2-8... | Pass |
| W07 | Shift Swap & Coverage | Second request for the same shift while pending | 400; SWAP_ALREADY_PENDING | 400; SWAP_ALREADY_PENDING: There is already a pending swap request for this shift. | Pass |
| W08 | Shift Swap & Coverage | Manager approves before the colleague accepted | 400; INVALID_STATUS | 400; INVALID_STATUS: The colleague has not accepted this request yet. | Pass |
| W09 | Shift Swap & Coverage | Laila answers a request that was not sent to her | 403; FORBIDDEN | 403; FORBIDDEN: Only the colleague who was asked can answer. | Pass |
| W10 | Shift Swap & Coverage | Sara answers with an invalid decision "maybe" | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Decision must be accept or decline. | Pass |
| W11 | Shift Swap & Coverage | Sara accepts the request | 200; status PendingManager | 200; {"swapId":"36559c46-440a-4011-bf56-8df81f19ebe8","assignmentId":"af44b296-6f3c-47a0-81e2-8... | Pass |
| W12 | Shift Swap & Coverage | Staff user tries to approve as manager | 403; FORBIDDEN | 403; FORBIDDEN: Only a manager can do this. | Pass |
| W13 | Shift Swap & Coverage | Manager lists requests waiting for approval | 200; contains the swap | 200; [{"swapId":"36559c46-440a-4011-bf56-8df81f19ebe8","assignmentId":"af44b296-6f3c-47a0-81e2-... | Pass |
| W14 | Shift Swap & Coverage | Manager approves the swap | 200; Approved + assignment moved to Sara | 200; {"swapId":"36559c46-440a-4011-bf56-8df81f19ebe8","assignmentId":"af44b296-6f3c-47a0-81e2-8... | Pass |
| W15 | Integrated / API Gateway | Schedule updated automatically: Sara now has the shift | 200; shift in Sara's list | 200; {"weekStart":"2026-12-28","weekEnd":"2027-01-03","shifts":[{"assignmentId":"af44b296-6f3c-... | Pass |
| W16 | Integrated / API Gateway | Schedule updated automatically: Omar no longer has it | 200; shift not in Omar's list | 200; {"weekStart":"2026-12-28","weekEnd":"2027-01-03","shifts":[]} | Pass |
| W17 | Shift Swap & Coverage | Approve the same swap twice | 400; INVALID_STATUS | 400; INVALID_STATUS: This request is already Approved. | Pass |
| W18 | Shift Swap & Coverage | Respond to a swap that does not exist | 404; SWAP_NOT_FOUND | 404; SWAP_NOT_FOUND: Swap request not found. | Pass |
| W19 | Shift Swap & Coverage | List swaps with an invalid status filter | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: Status must be one of: PendingColleague, PendingManager, Approved, Rejected, Declined, Cancelled. | Pass |
| W20 | Shift Swap & Coverage | Colleague declines a request | 200; status Declined | 200; {"swapId":"6b1f18ea-1bac-4d34-ab32-558cb7d0fdc5","assignmentId":"7e7da1db-0091-45de-825a-0... | Pass |
| W21 | Shift Swap & Coverage | Uncovered shifts after filling Cashier positions | 200; Cashier no longer short (Supervisor, Stock still short) | 200; {"weekStart":"2026-12-28","weekEnd":"2027-01-03","totalShifts":1,"uncoveredShifts":1,"miss... | Pass |
| G01 | Integrated / API Gateway | Unknown method/route DELETE /api/shifts | 404; stopped by API Gateway or ROUTE_NOT_FOUND | 404; {"message":"Not Found"} | Pass |
| G02 | Integrated / API Gateway | Malformed JSON body (trailing comma) | 400; VALIDATION_ERROR: body is not valid JSON | 400; VALIDATION_ERROR: Request body is not valid JSON. | Pass |
| G03 | Integrated / API Gateway | CORS preflight from our website origin | 204; Access-Control-Allow-Origin: http://localhost:4566 | 204;  | Pass |
| G04 | Integrated / API Gateway | CORS preflight from another origin (evil.example) | no Access-Control-Allow-Origin header | 204; Access-Control-Allow-Origin: (none) | Pass |
| H23 | Shift Scheduling | Unassign an assignment that is not on this shift | 404; ASSIGNMENT_NOT_FOUND | 404; ASSIGNMENT_NOT_FOUND: Assignment not found on this shift. | Pass |
| H24 | Shift Scheduling | Unassign Nour from the shift | 200; employee removed from the shift | 200; {"message":"Employee removed from the shift."} | Pass |
| S26 | Staff & Availability | Manager tries to delete their own account | 400; VALIDATION_ERROR | 400; VALIDATION_ERROR: You cannot delete your own account. | Pass |
| S27 | Staff & Availability | Delete employee Nour (no upcoming shifts now) | 200; employee removed | 200; {"message":"Nour Test was removed."} | Pass |
| S28 | Staff & Availability | Delete job role that nobody uses any more | 200; job role deleted | 200; {"message":"Job role Barista tuoku deleted."} | Pass |
| S29 | Staff & Availability | Deleted employee cannot use the old token | 401; UNAUTHORIZED | 401; UNAUTHORIZED: This account no longer exists. | Pass |
| G05 | Staff & Availability | Logout, then use the old token | 401; UNAUTHORIZED | 401; UNAUTHORIZED: Your session has expired. Please log in again. | Pass |
