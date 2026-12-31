# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.32.0] - 2026-12-31

### Changed

- Attendance uses the same month navigation as Shift Management.
- Employees, Planned Hours, and OFF sit above the table.
- The employee column combines name, employee number, and division.
- Day cells and the legend use the updated status colors in both themes.
- The legend sits below the table and matches the day cells.

### Removed

- The shift filter. Search and division remain, and Reset appears only
  while a filter is active.
- The row number and separate division columns.
- The Month, Source, and Mode summary cards.

### Fixed

- Holiday text and status colors follow the app light and dark theme.

## [0.31.0] - 2026-12-31

### Added

- My Calendar shows a personal month view with shift chips, Sunday and
  holiday highlighting, rotation-window highlighting, and a day panel.
- Viewing can switch to another employee. Clicking a name on the Schedule
  tab opens that person in My Calendar.
- Plan my shifts lets the signed-in employee change future-month choices.
  The calendar stays view-only until then.

### Changed

- The My Calendar toolbar groups month navigation, This month, Viewing,
  and Plan my shifts.
- The shift legend sits below the calendar. Rotation window and Sunday /
  holiday toggles sit on the schedule summary row.
- The WeCom calendar reminder points to Organization > Shift > My Calendar.

### Fixed

- Saving OFF, 1, or 4 from the calendar updates an already generated
  schedule for that month, so Schedule and My Calendar stay in sync.

## [0.30.0] - 2026-12-31

### Changed

- The Position dropdown in the account form only lists positions of the
  selected division. Management lists positions without a division.
- Changing the division clears a position that does not belong to it.
  Existing records keep showing their current position when opened.
- Position is now required when adding an account or saving employee details.

## [0.29.0] - 2026-12-31

### Added

- Separate permissions for schedule export, WeCom calendar reminders,
  attendance sync, and viewing, submitting, and managing leave requests.
- Permission dependencies: selecting an action also selects the access it
  needs, and the roles API enforces the same rules.
- A dedicated API for the organization summary page.

### Changed

- Shift permissions are grouped into Schedule, My Calendar, and Setup.
- Manual attendance sync moved to the attendance page.
- Managing all leave requests depends on the leave manage permission
  instead of the admin role name.
- Leave approvers can always see requests from the people they approve.
- Employee management is covered by the accounts permission.

### Removed

- Legacy attendance manage and employee permissions.
- The unused work schedules API.

### Security

- Leave approvers and calendar owners are taken from the signed-in session.
- The calendar API enforces future-month and rotation locks.

## [0.28.0] - 2026-12-29

### Changed

- Shift Management uses a redesigned layout: daily-use and setup tabs,
  holidays as a tab, one button hierarchy, and one color per shift.
- Schedule columns can highlight Sunday, public holidays, and the rotation
  window, with toggles for the rest-day and rotation highlights.
- Edit Schedule for the current month is in the More menu.

### Added

- A day panel for picking calendar shifts.
- Confirmation before generate, disable, and clear-month actions.

### Fixed

- Clear month now applies only to the visible month.

## [0.27.0] - 2026-12-29

### Changed

- Organization menu is a flat list: Summary, Shift, Attendance, and Leave / Permission.
- Organization pages now live at `/organization/summary`, `/organization/attendance`, and `/organization/leave`.
- The dashboard Organization card opens `/organization/summary`.
- Old paths `/organization/overview`, `/organization/attendance/daily-attendance`, `/organization/attendance/leave`, and `/organization/attendance/overview` redirect to the new pages.

### Removed

- Attendance Overview (`/organization/attendance/overview`) is removed from the menu and the app.

## [0.26.3] - 2026-12-26

### Fixed

- Upload and file-serving paths for training, weekly reports, safety, and
  sparepart images stay inside the configured upload directory.
- `next build` no longer warns that Turbopack traced the whole project
  because those upload roots come from environment variables.

## [0.26.2] - 2026-12-26

### Added

- `GET /api/report/areas` returns the report area list used by Weekly Reports.

### Fixed

- Weekly Reports no longer shows another area's report on the MOM tab.
  The page waits for a valid area before loading lines, ignores stale
  responses when the tab changes, and keeps rows and attachments scoped
  to the active area.
- `GET /api/report/lines` rejects an invalid `areaId` instead of returning
  every area.

## [0.26.1] - 2026-12-25

### Changed

- Legacy routes `/organization/employees`, `/user-management/employees`,
  `/user-management/pic`, and `/daily-operation/configuration/users` now redirect
  straight to `/user-management/accounts`.

### Removed

- Unused `EmployeesManager` component (replaced by User Management → Accounts).
- `DELETE` and `PATCH` handlers on `/api/organization/employees/[id]`.
- `DELETE` handler on `/api/settings/accounts/[id]` (no UI; accounts are
  disabled, not deleted, to keep history).
- Cron stub `/api/cron/attendance-wecom` (it returned 410; reminders run in-app).
- One-off DB helper scripts that were used to prepare data from local Excel
  files (`verify-report-import`, `update-training-session-topics`,
  `translate-it-report-xlsx`, `translate-report-weekly-xlsx`).

## [0.26.0] - 2026-12-25

### Added

- Calendar self-service (`personal_off_days.shift_code`, migration 061):
  employees can submit `OFF`, `1`, or `4` on their own calendar, and Fixed
  employees can choose `D` on national holidays.
- Current-month schedule generate (tomorrow onward) and current-month manual
  schedule edit portal with diff summary, gated by
  `organization.shift.generate.current` and `organization.shift.schedule.edit_current`
  (migrations 061, 062).
- National Holidays portal (`/organization/shift/holidays`, migration 063) with
  Add/Edit modals, `ConfirmDialog` delete, localized Excel template download
  (EN/CN), and Excel import, gated by `organization.shift.holiday.manage`.
- Automatic WeCom calendar reminder scheduler on the 25th and 28th at 09:00
  Asia/Jakarta, plus manual preview/send UI on the Shift page.
- Daily Attendance Work Hours column and 173-hour monthly Total Hours rule
  (hours above 173 weighted 1.5x normal / 2x on national holidays) with red
  holiday markers.
- Employee `attendance_end_date` and fixed `status_reason` (migration 064) on
  User Management → Accounts Disable and Edit flows, automatically purging
  schedule/attendance/personal-off rows after the end date while keeping
  history up to that date.
- Weekday labels (`SUN`–`SAT` / `周日`–`周六`) on Shift Schedule date headers.

### Changed

- Schedule generate applies national holiday `OFF` for Fixed employees across
  all years, preserves manual calendar rows (`rotation_rule_id IS NULL`), and
  keeps a mid-month leaver's worked days up to `attendance_end_date`.
- Daily Attendance sync, Schedule generate, and leave approval respect the
  employee's `join_date` to `attendance_end_date` range.

### Fixed

- Fixed Template overlay now replaces previously generated shifts while
  preserving manual calendar edits.
- Aligned `shift_fixed_templates` collation to `utf8mb4_general_ci` (migration
  065) to resolve `Illegal mix of collations` in Calendar Reminder queries.

## [0.25.0] - 2026-12-24

### Added

- Fixed Weekly Template: each Fixed employee (not in rotation) has a weekday
  shift pattern (Monday to Sunday) with shift codes D, N, 1, 4, or OFF. It is
  edited on the Fixed Template tab of the Shift page.
- Permissions `organization.shift.generate` (generate schedules without a
  subordinate requirement) and `organization.shift.template.manage` (edit
  templates). Migration 060 grants both to every role that already has
  `organization.shift.manage`, so no access is lost.

### Changed

- Schedule generate uses the Fixed template for Fixed employees from 2027.
  A template day wins. A blank Sunday is OFF. A blank Monday to Saturday keeps
  the generated shift. Personal OFF entries still override the template.
- Schedule generate no longer requires the current account to have active
  subordinates. The permission `organization.shift.generate` is the gate.
- December 2026 and earlier keep the old generate rules.

### Added

- Shift Master portal: add a shift, edit its paid hours, break minutes, OT start,
  and effective date, and enable or disable a shift. Disabling keeps the history.
- Shift `4S` (Saturday half day, 08:00–11:30, 3.5 paid hours, effective
  2027-01-01). Migration 059 adds the hours columns to `shift_masters`.
- Annual leave can be requested for 08:00–11:30, 08:00–20:00, 12:45–20:00,
  13:00–20:00, and night windows 20:00–00:00, 00:00–08:00, and 20:00–08:00.

### Changed

- One shift hours engine is used by attendance sync, leave approval, Daily
  Attendance, the WeCom roster, and the overview.
- Annual leave cost follows the shift: 1 day when the leave covers 8 hours or
  more, otherwise 0.5 day. Shift 4 full day costs 0.5.

### Fixed

- Unpaid leave (UPL) deducts only the hours that overlap the shift's work
  segments. Breaks and time after the shift end are not deducted, and the
  30-minute rounding is removed.
- Full-day annual leave and sick leave read 8 hours. Partial annual leave and
  sick leave read the remaining work hours of the shift.

## [0.23.1] - 2026-12-24

### Changed

- Department labels are now Division in the Organization, Report, and Dashboard
  screens and in the shift Excel export. The Mandarin label is 部门.

### Fixed

- Approved overtime is counted in full hours from the start of overtime for
  each shift: 17:45 for shift 1 and OFF days, 20:00 for D, 08:00 for N, and
  13:00 for shift 4, including Saturday. Staying on shift 1 until 20:00 counts
  as 2.5 hours, and full hours count after 20:00.
- Daily Attendance, Leave / Permission, and the WeCom roster use the same
  overtime calculation.
- Daily Attendance cells show only the overtime hours, not the total hours of the
  day.
- Inactive or excluded employees appear in a month that has started and has
  attendance data. Future months show only employees in the schedule.
- Generating a schedule removes leftover rows for employees who are no longer in
  the schedule.

## [0.23.0] - 2026-12-24

### Added

- Permission `organization.shift.rotation.manage` (Manage rotation & assignment)
  covers saving the Pair A / Pair B rotation and changing employee D/S, N/S, and
  Fixed/Rotation assignments. Migration 058 grants it to `admin` and `superadmin`
  only; other roles get it from the Roles page.
- Logs Center is visible to accounts that hold `settings.access`.

### Changed

- The permission tree matches the sidebar. Organization lists Summary, Shift, and
  Attendance; User Management lists Accounts, Positions, and Roles; Logs Center is
  its own top-level module.
- The role permission picker shows each module with a selected count and a READ or
  WRITE badge per action, plus Read Only and Clear All. Contrast is adjusted for
  light theme.
- The role modal has a header with a subtitle, a single-column layout (Role Name
  above Description), and a footer summary of selected permissions and modules.
  Only the permissions list scrolls.
- On the Shift page, rotation controls are disabled without
  `organization.shift.rotation.manage`. Generate Schedule saves rotation pairs only
  for accounts that hold that permission.
- The organization employees endpoint accepts any organization view or manage
  permission.
- Training and weekly report entries in the permission tree use the Session and
  Weekly Report labels.

### Fixed

- User Management appears in the sidebar only for accounts that hold an account,
  position, or role permission. `employee.read` no longer opens it.
- The Accounts sidebar entry uses the id `accounts`.

## [0.22.9] - 2026-12-23

### Added

- `db/backfill-leave-unified.mjs`, a production backfill for the unified leave
  table. It copies records from the three legacy leave tables into
  `attendance_leave_permissions_request` and remaps
  `attendance_daily.leave_request_id`. It is a dry run unless `--apply` is
  passed; `--apply` runs in one transaction and refuses to run when the target
  table already has rows.

## [0.22.8] - 2026-12-23

### Changed

- Disabling an account sets the employee's status to Inactive, and enabling it
  sets the status to Active. The Employee Status field is removed from the
  Account form.
- In the Account form, Employment Type sits beside Position, and Work Location
  sits beside Join Date. The layout is the same in Add and Edit.

## [0.22.7] - 2026-12-23

### Fixed

- The Reports To dropdown in the Account form excludes disabled login accounts
  and non-active employee records.
- In Edit mode, Work Location now appears in the Organization & Employment
  section instead of Personal Information, matching Add mode.

## [0.22.6] - 2026-12-23

### Changed

- The AGENTS.md note on sparepart material code renumbering now describes the
  test database state and the re-run requirement after a production clone.

## [0.22.5] - 2026-12-22

### Fixed

- Buttons, links, selects, and checkbox or radio controls show a pointer
  cursor. Disabled controls show a not-allowed cursor. Clickable cards, rows,
  and chart elements already had a pointer cursor.

## [0.22.4] - 2026-12-22

### Removed

- The Accounts subtitle and the four KPI cards (Total Directory, Enable
  Accounts, Daily Operation PIC, and Disable Accounts).

### Changed

- The Person column shows one name in the active language (EN or CN).
- Accounts and Positions tables use fixed column widths, so columns keep their
  size when content is shorter.
- The Actions header is centered on Accounts and Positions. Positions Level,
  Active, and Employees values are centered.
- The account search field is wider, and the search and division filters are
  more compact. Employee column text is smaller.

## [0.22.3] - 2026-12-22

### Changed

- Full Name and Chinese Name are disabled in Edit mode; read-only Employee ID
  and Name fields match the input font size.
- Organization & Employment form layout places Employee Status beside
  Position, Reports To full width below, Employment Type and Join Date next,
  and Work Location full width at the bottom in Add mode.
- Employee Status dropdown choices are limited to Active and Inactive (legacy
  stored values remain selectable in Edit so they are not overwritten).

### Fixed

- In Add Account, Reports To stays hidden until a position is selected and
  resolves same-division Staff candidates for level-4 Technician positions
  even when Division is left as Management.

## [0.22.2] - 2026-12-22

### Changed

- Chinese Name is required when adding or editing an account. The form and
  the accounts API both reject an empty value.
- Accounts with no division show Management (管理层) instead of No division
  (Department) across User Management.
- The Accounts Profile modal no longer has Edit and Disable buttons in its
  footer. Use the table actions instead.

### Fixed

- The Account role pill and Enable button keep light-theme colors in light
  mode and use brighter success and danger colors in dark mode.
- Section titles in the Add and Edit account form align with their icons.

## [0.22.1] - 2026-12-22

### Fixed

- Clickable controls in User Management show a pointer cursor: buttons,
  dropdowns, sortable headers, checkboxes, and tabs. Disabled controls keep
  the not-allowed cursor.

## [0.22.0] - 2026-12-22

### Added

- User Management → Accounts is one page for login accounts and employee
  records. Add Account / Employee creates both in one form, including
  personal details, organization and employment, schedule and visibility
  flags, and the login role and Daily Operation PIC.
- Accounts table has sortable columns (all except Actions), KPI cards for
  enabled and disabled accounts, and a filter that defaults to Enable accounts.
- Disable and Enable actions beside Edit. Disabling blocks sign-in, removes
  the Daily Operation PIC, and turns off schedule, attendance, org chart, and
  directory visibility. Past records are kept. Enabling restores visibility.
- Account profile modal shows login status, system role, and organization details.

### Changed

- Account edit no longer has a separate Login Account Active checkbox. Use
  Disable or Enable instead.
- The Delete action for employee records is replaced by Disable, so an
  employee ID is never recreated as a duplicate.
- Positions table shows one Name column in the active language.
- The old Employees pages redirect to User Management → Accounts.

## [0.21.0] - 2026-12-15

### Added

- The Users account form includes a Daily Operation PIC dropdown
  (Assigned / Not assigned).

### Changed

- Daily Operation PIC is managed from User Management → Users. The separate
  Operation PIC page redirects there, and the sidebar item is removed.

## [0.20.1] - 2026-12-09

### Changed

- Positions with no division are labeled Management (管理层) instead of
  Cross-division.
- Employee cards show the position name without a Division block or a
  Position heading.

### Fixed

- The shift schedule includes active employees who have no division, labeled
  Management, when Include in schedule is on.

## [0.20.0] - 2026-12-07

### Added

- Leave lists and annual leave balance follow position level and division
  access rules. Admin and Super Admin still see everyone.
- The leave workspace shows the viewer's annual leave balance, with a
  dropdown of people in scope and a matching balance chip on the request
  form. Annual leave is disabled when remaining balance is zero.
- Leave requests are paginated with page-size options matching stock lists.
- Rejecting a leave request opens a reason modal with quick templates,
  stores `rejection_reason` on leave history, and sends a rejected WeCom
  card.
- Employee supervisor choices are filtered by position: Technician picks
  same-division Staff; Staff picks Supervisor.

### Changed

- The leave request page is redesigned: filters, row actions, type and
  status badges, dark theme contrast, schedule controls, CSV export
  labels, and an inspection modal with clearer OA number states.
- Tab badges count pending requests only. OA number filters apply to
  approved requests only.
- New leave forms default to the logged-in employee.

## [0.19.0] - 2026-12-03

### Added

- Saving an employee moves direct reports when a Staff seat changes. The
  one remaining Active staff in that position and division receives them.
  The new Active Staff also takes same-division active people at a lower
  level whose manager is not another active Staff. Saved activities and
  leave stay unchanged.

### Changed

- The org chart keeps a division under the Supervisor when that division's
  manager is not on the chart.
- Lead is the single person at a division's highest level. A Staff position
  at that level stays Lead. Several non-staff peers at the same level are
  not marked Lead.

## [0.18.1] - 2026-12-03

### Changed

- Account and employee status on the Users list are pills again. Active is
  green and Inactive is red.
- The Assign button on Operation PIC uses a green outline, matching Unassign.

### Fixed

- Add employee only lists users who do not already have an employee record.
- Position choices in the employee form follow that person's division.

## [0.18.0] - 2026-12-01

### Added

- Operation PIC lists assigned and unassigned accounts. Assigning or
  unassigning only changes who can be chosen on a new activity. Saved
  activities keep their original PIC.

### Changed

- The PIC table keeps each column at a fixed share of the width.
- The assign confirmation uses an Assign button instead of Delete.

### Fixed

- Adding a daily activity shows an alert and stays closed when the
  signed-in account is not an assigned PIC. The create API rejects that
  request as well.

## [0.17.0] - 2026-12-01

### Added

- User Management replaces Settings. The sidebar groups Accounts (Users,
  Operation PIC, and Employees) and Roles. Old Settings, employee, and PIC
  URLs redirect to the new pages.
- Positions can be added and edited, with a level and an active flag. A
  lower level sits higher in the hierarchy.
- Each employee has flags for shift schedule, daily attendance, the org
  chart, and the employee directory.
- An account can be created with no division, for people who report
  directly to the department. Division can be set, moved, or cleared when
  editing the account.

### Changed

- The org chart follows the stored manager and position level. Lead is the
  highest rank inside a division.
- Leave approval stays on the position chain: a technician is approved by
  staff in the same division, staff by the supervisor, and a supervisor
  approves their own request. The department manager remains on the chart
  and does not approve the supervisor's leave.
- The employee directory and assign form are restyled. Status choices are
  Active and Inactive. An Active employee cannot be deleted.
- The Users list searches and filters by division, account, employee, and
  PIC. Last login is no longer shown there.

### Removed

- The Settings menu and the User Management tab bar.
- The Daily Operation master Users tab. PIC assignment is under User
  Management.

## [0.16.5] - 2026-11-25

### Changed

- Leave and permission approval follows position. A technician is approved
  by the staff member in the same division, and a staff member is approved
  by the supervisor. Only a supervisor can approve their own request.
- The Supervisor position can be selected on an employee. The supervisor
  field is hidden when that position is selected.
- The leave WeCom card draws approval marks as check icons.

## [0.16.4] - 2026-11-20

### Fixed

- Weekly report Updated By now shows the account that last saved
  attachments or submitted the week. Created By stays the original
  drafter.

## [0.16.3] - 2026-11-20

### Changed

- `npm run dev` and `npm run dev:test` load the matching `.env` file through
  `scripts/dev-with-env.mjs`, so a leftover shell `DB_NAME` does not override
  the chosen database.

## [0.16.2] - 2026-11-05

### Fixed

- Stock Overview rows open the material detail modal again on click.
  Material stock analysis on Movement History is unchanged.

## [0.16.1] - 2026-11-05

### Fixed

- Organization overview zoom dialogs (schedule variances, mismatch
  employees, and recent requests) portal to `document.body` so the
  overlay covers the full viewport outside the AppShell scroll area.

## [0.16.0] - 2026-10-28

### Added

- Logs Center opens a detail drawer with the event id, target, before and
  after values, device, and client IP. The migration runner stores
  `ip_address` and `user_agent` on `logs_center_events`.
- The organization chart places a Supervisor between the department
  manager and the division leads. Migration seeds the Supervisor position.
- Daily attendance and leave can post a WeCom notice, including a
  generated image.

### Changed

- Organization chart zoom stays within the fitted frame, and person cards
  use a light blue tint.
- A browser that opens the app directly is logged by its connection
  address. `TRUST_PROXY=1` is only for a reverse proxy that sends
  `X-Forwarded-For` or `X-Real-IP`.
- Safety overview cards use shorter labels.

### Fixed

- Leave remarks and WeCom notices stay with the leave record.
- An ALPA leave day is shown as A on the daily attendance list.
- Shift generation treats a supervisor by user id, matching Organization
  Management.

## [0.15.0] - 2026-10-26

### Added

- Logs Center writes one remark for each successful save. The sentence
  names the object and what changed, in English and in Chinese.
- The Chinese sentence is stored and included in search. The screen shows
  the sentence for the selected language, and the actor line shows the
  localized name with the employee number.
- Named remarks cover password changes, accounts, roles, sparepart
  movements and masters, daily operation imports and masters, weekly
  reports, safety reports, training sessions, ITSM imports, and
  organization employees, leave, attendance, and shifts.
- Logs Center stores the Chinese sentence and the structured change on
  `logs_center_events`. The migration runner adds those columns when they
  are missing.

### Changed

- Changing your own password is recorded as an account update: Change
  Password.
- An unchanged save, a failed validation, and an import that changes
  nothing write no remark.
- An ITSM import remark counts new requests and updated requests
  separately.
- The action filter includes Save, Submit, Reopen, and Import.

## [0.14.1] - 2026-10-08

### Changed

- Renamed database tables to a module prefix. Daily Operation records,
  categories, subcategories, types, and statuses now start with
  `daily_operation_`. Login roles and permissions start with `access_`.
  Units of measure are `sparepart_uoms`.
- Existing rows, ids, and foreign keys move with the rename. Queries use
  the new names. `users`, `system_users`, and `sparepart_categories` are
  unchanged.

## [0.14.0] - 2026-10-08

### Added

- Logs Center, placed directly under Settings and kept off the dashboard.
  It keeps a permanent record of sign-in, sign-out, and data changes.
- Logs Center filters for module, action, and a from/to time. The range
  defaults to the current day, 00:00:00 through 23:59:59. Search matches
  remarks, name, or employee ID.
- Daily Operation activities show the record ID, search accepts that ID,
  and View opens the saved entry read-only beside Edit and Delete.

### Changed

- Activity columns keep a fixed width so the action buttons stay visible
  when a name or description is long.
- Logs Center shows the date above the time, without milliseconds. Module
  and action labels are uppercase.

## [0.13.0] - 2026-10-08

### Changed

- Organization Overview: Schedule Variance lists the newest dates first,
  in both the compact cards and the full list.

## [0.12.0] - 2026-10-07

### Added

- Change Request activities can post a sparepart goods issue (201) on save:
  one material, quantity, Issued To, and a storage location limited to points
  that have stock.
- Issued To is entered on the activity. The transaction note records the
  change request; the line note is left blank.
- Required issue fields are marked, and validation names only the fields that
  fail, including quantity above available stock.
- A linked activity cannot be deleted, and Reverse stays disabled on a
  sparepart document that an activity points to. After posting, the material
  fields stay visible but read-only and the activity type stays locked.

## [0.11.0] - 2026-10-07

### Changed

- Sparepart Stock detail: show Level Code and Level Name as separate columns
  (no longer combined as `CODE — Name`).
- Stock levels seed (`L01`–`L04`): English names are now `1ST FLOOR` …
  `4TH FLOOR` (Chinese labels unchanged).

## [0.10.0] - 2026-10-07

### Changed

- Sparepart Overview: restyle Top 5 Used as list cards (rank badge, code,
  name, category chip, qty pill) with soft card shadow that is not clipped
  on the last item.

## [0.9.0] - 2026-10-07

### Changed

- Daily Operation: rename activity type `Request` to `Access Request`
  (`mes_type.name_en`); Chinese label unchanged. Excel import still accepts
  legacy `Request` as an alias.

## [0.8.1] - 2026-10-07

### Fixed

- Insights User Ranking: compact view shows the top 10 people; expand opens
  the full ranking only when more than 10 people are in range.
- Insights User Ranking: hide the "showing top 10 · N total" hint and expand
  affordance when the ranking has 10 or fewer people.

## [0.8.0] - 2026-09-22

### Changed

- Movement History: split the Material column into Material Code and
  Description (both toggleable via Filter Columns).

## [0.7.0] - 2026-09-22

### Added

- Report Summary: area (category) filter beside year/week/sub-item filters.

### Changed

- Summary filter dropdowns use fixed widths with ellipsis and hover tooltips.
- Shared dropdown menus cap visible height (~10 options) with scroll for the
  rest.

## [0.6.1] - 2026-09-22

### Changed

- Restyle Add / Edit / View Week Report form: numbered sections, dashed
  identity fields, AVG completion ring, completion progress bar, wider
  content column, and Attachments section below Sub-items.

## [0.6.0] - 2026-09-22

### Added

- Stock Overview export dropdown with a dedicated stock status report Excel
  (consumption this month, last outbound, stock status, amount placeholder).
- Shared bilingual export download filenames for Sparepart, Training, and
  Daily Operation exports (ITSM and Organization unchanged).

### Fixed

- Avoid Header clock hydration mismatch by rendering the live datetime only
  after client hydration.

## [0.5.0] - 2026-09-19

### Added

- Report → Weekly Report → Projects: list, create/edit/view project
  progress reports with draft/submitted status and file attachments.
- Sidebar entry, `report.project.*` permissions, and migration for
  `report_project_reports`, `report_project_lines`, and attachments.

### Changed

- Open Project Report Add / Edit / View in centered full-screen modals
  instead of side drawers.

## [0.4.0] - 2026-09-19

### Added

- Nest Sparepart Roles permissions under Material Movement (Documents,
  History, Posting) to match the sidebar.
- Separate `sparepart.history.read` and `sparepart.history.export` codes,
  with migration backfill from `document.read` and guest History read only.

### Fixed

- Point the ITSM overview barrel at `TicketMonitoring` (removed stale
  RecentTickets / OldestTickets exports that broke the production build).
- Remove an orphan Chinese `itsmAnalysis.ticketMonitoringSubtitle` key and
  type submission status literals in report count tests.

## [0.3.0] - 2026-09-18

### Added

- Auto-generate the next storage location code (`SL001`, `SL002`, …) on Add,
  read-only in the form, with server-side fallback when code is omitted.

## [0.2.3] - 2026-09-18

### Fixed

- Count dashboard Report Submitted weeks by Fridays in the calendar month
  (denominator 4 or 5), and require all areas submitted per week.
- Show Overview Current Week Submitted as areas submitted for the selected
  week, separate from the month dashboard count.

## [0.2.2] - 2026-09-18

### Fixed

- Render and store training session topics in ALL CAPS, including while typing.

## [0.2.1] - 2026-09-15

### Fixed

- Redirect `/daily-operation` to `/daily-operation/activities` and remove the
  unused hub landing page.

## [0.2.0] - 2026-09-10

### Added

- Auto-generate a read-only material code after a category is selected.
- Add Category and UoM from the item form dropdowns via a popup.
- ERP Item Code on the material master (form, items list, and detail).
- Material Movement menu with Movement Documents, Movement History, and
  Stock Transactions.
- Per-material movement history ledger.
- Stock levels L01–L04 (item × storage location × level) on posting,
  balances, and documents. Existing stock backfills to L01.

### Changed

- Brand EN and Brand CN are required, with charset checks and auto-capitalized
  English text fields.
- Inactive and delete are blocked when material stock is not zero.
- Keep a fixed height and empty state for Top 5 Used on Sparepart Overview.
- Transfer 311 can move between levels, including the same location on a
  different floor.

## [0.1.2] - 2026-09-10

### Fixed

- Show the ASSEMBLY category Chinese label as 流水线 instead of 管道, including
  assembly rack location names.
- Localize Unit of Measure names on Stock Overview when Chinese is selected.
- Show document line descriptions using the material name for the active
  language.

## [0.1.1] - 2026-09-10

### Fixed

- Keep the sidebar scroll position when navigating between pages so menus
  such as Reports stay in view instead of jumping back to the top.

## [0.1.0] - 2026-07-21

### Added

- Initial baseline of the IM Operations Hub: report, safety, training, and
  sparepart modules, authentication and RBAC, and the dashboard.

[Unreleased]: https://github.com/rafadil12/im-operations-hub/compare/v0.2.3...HEAD
[0.2.3]: https://github.com/rafadil12/im-operations-hub/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/rafadil12/im-operations-hub/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/rafadil12/im-operations-hub/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/rafadil12/im-operations-hub/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/rafadil12/im-operations-hub/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/rafadil12/im-operations-hub/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/rafadil12/im-operations-hub/releases/tag/v0.1.0
