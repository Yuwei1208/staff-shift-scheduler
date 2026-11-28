# Swap & Coverage service: tests on the deployed API

API: http://localhost:4566/restapis/c796cb198b/prod/_user_request_
Run at: 2026-11-28T15:09:38.943Z
Result: 43 of 43 passed

| ID | Scenario | Expected | Actual | Result |
|---|---|---|---|---|
| TS-01 | List requests without a token | 401 | 401 Login token is missing | Pass |
| TS-02 | List requests with a fake token | 401 | 401 Login token is invalid or expired | Pass |
| TS-03 | Manager tries to ask for a swap | 403 | 403 Only employees can do this | Pass |
| TS-04 | Ask for a swap without colleagueShiftId | 400 | 400 colleagueShiftId is required | Pass |
| TS-05 | Ask to swap with yourself | 400 | 400 You cannot swap with yourself | Pass |
| TS-06 | Filter the list by an unknown status | 400 | 400 status must be one of PENDING, ACCEPTED, APPROVED, DECLINED, REJECTED | Pass |
| TS-07 | Ask for a swap with a shift that does not exist | 404 | 404 Shift shift_999 not found | Pass |
| TS-08 | Open a swap request that does not exist | 404 | 404 Swap request not found | Pass |
| TS-09 | Offer a shift you are not assigned to | 409 | 409 Ali Hassan is not assigned to shift_102 | Pass |
| TS-10 | Ask an inactive colleague | 409 | 409 Youssef Nabil is not an active employee | Pass |
| TS-11 | Offer a shift that has already started | 409 | 409 shift_001 has already started | Pass |
| TS-12 | Colleague already works the offered shift | 409 | 409 Mona Adel already works shift_101 | Pass |
| TS-13 | Colleague cannot do the job role | 409 | 409 Karim Fathy cannot work as Cashier | Pass |
| TS-14 | Requester is not available for the other shift | 409 | 409 Ali Hassan is not available during shift_201 | Pass |
| TS-15 | Colleague already works another shift at that time | 409 | 409 Sara Ahmed already works shift_102 at that time | Pass |
| TS-16 | Ali asks Sara for a valid swap | 201 | 201 undefined | Pass |
| TS-17 | Ali sends the same request again | 409 | 409 There is already an open swap request for one of these shifts | Pass |
| TS-18 | Another employee opens the request | 403 | 403 You cannot see this swap request | Pass |
| TS-19 | Another employee tries to accept it | 403 | 403 Only the colleague who was asked can respond | Pass |
| TS-20 | Colleague sends an unknown decision | 400 | 400 decision must be ACCEPT or DECLINE | Pass |
| TS-21 | Manager reviews before the colleague accepts | 409 | 409 Only accepted requests can be reviewed, this one is PENDING | Pass |
| TS-22 | Sara accepts | 200 | 200 undefined | Pass |
| TS-23 | Sara tries to approve her own swap | 403 | 403 Only managers can do this | Pass |
| TS-24 | Manager approves and the schedule is updated | 200 | 200 undefined | Pass |
| TS-25 | Ali offers shift_101 again after the swap | 409 | 409 Ali Hassan is not assigned to shift_101 | Pass |
| TS-26 | Ali tries to withdraw an approved swap | 409 | 409 This request is already APPROVED and cannot be withdrawn | Pass |
| TS-27 | Ali lists his requests | 200 | 200 1 request(s) | Pass |
| TS-28 | Ali asks to swap back | 201 | 201 undefined | Pass |
| TS-29 | Ali withdraws the pending request | 200 | 200 undefined | Pass |
| TS-30 | Open the withdrawn request | 404 | 404 Swap request not found | Pass |
| TS-31 | Ali asks to swap back again | 201 | 201 undefined | Pass |
| TS-32 | Sara declines | 200 | 200 undefined | Pass |
| TS-33 | Ali asks to swap back again | 201 | 201 undefined | Pass |
| TS-34 | Sara accepts | 200 | 200 undefined | Pass |
| TS-35 | Manager rejects with a note | 200 | 200 undefined | Pass |
| TS-36 | Ali asks to swap back a last time | 201 | 201 undefined | Pass |
| TS-37 | Sara accepts | 200 | 200 undefined | Pass |
| TS-38 | Manager approves and the schedule is back as before | 200 | 200 undefined | Pass |
| TS-39 | Manager lists approved requests | 200 | 200 2 request(s) | Pass |
| TS-40 | Manager checks shifts short of staff | 200 | 200 2 shift(s) short of staff | Pass |
| TS-41 | Employee tries to check shifts short of staff | 403 | 403 Only managers can do this | Pass |
| TS-42 | Manager checks coverage with a wrong date | 400 | 400 weekStart must be a date like 2026-12-07 | Pass |
| TS-43 | Manager checks a week with a public holiday | 200 | 200 1 shift(s) short of staff, holiday: 2027-01-07 Christmas Day (Orthodox) | Pass |
