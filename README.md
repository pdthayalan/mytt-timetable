# my TT — Timetable Planner

my TT is an independent browser timetable application. Developed by **Dheenathayalan**. It does not modify, embed, or rename aSc Timetables.

## Open TT

Double-click `TT.html` or `dist/index.html`. No installation, account, or server is needed for local use. Keep the files in `dist` together. For a consistent browser storage origin, run `Start-TT.ps1` and open the printed local URL.

## Features

- Manage teachers, classes, subjects, rooms, and weekly lesson requirements.
- Configure 1–7 days, 1–12 periods per day, lesson length, and multiple daily breaks. In **Settings → Daily breaks**, use **Add break** and set each break's name, following period, and length; remove a row with × and save settings. These breaks repeat on every school day. Lesson times and CSV exports include all break durations.
- Set teacher, class, and room unavailability.
- In **Settings → Period timings**, choose **Individual period times** to enter a different start and end for each period. Leave enough time between periods for any named break. Choose a 12-hour (AM/PM) or 24-hour clock for timetable headers and printing. CSV times use 24-hour format.
- In **Lessons**, set **Lesson length (consecutive periods)** up to the number of periods in a school day. Lessons of three periods or more can pause at breaks and resume in the next teaching period. The timetable displays the same card on both sides of each break. Two-period lessons can continue across a break named Lunch or Lunch Break. Each teaching period must be available.
- In **Classes → Add or Edit class**, check **Split into batches** and set **Number of batches**. TT creates names such as Batch A and Batch B. Assign each lesson to a batch or choose **Whole class**. The timetable stacks shorter cards for parallel batches in the same class row.
- In **Classes → Add or Edit class**, choose **Home classroom** or **Shared classroom** and select a room. The room supplies the class’s **Hall No.** in SSMIET printouts and is preselected for new lessons for that class. Use the **Use home classroom** checkbox when editing a lesson to assign the class’s home room.
- In **Rooms → Add or Edit room**, check **Shared room** to let different classes use the room in the same period. Teacher and class conflicts and room availability still apply.
- In **Lessons**, select all the teachers who teach a session together. The timetable reserves each teacher for the entire session and displays the lesson in each teacher’s view.
- Generate a schedule that avoids teacher, class, and fixed-room clashes.
- A compact desktop-style workspace with a command ribbon, timetable grid, and tray of lesson cards.
- The compact toolbar stays visible while scrolling. Workspace zoom (10–200%) scales the timetable and card tray, with minus/plus controls, a percentage selector, and Fit width. The chosen percentage is remembered in this browser. Printing uses the normal scale.
- Create one card per weekly lesson session. Choose **Create cards** to see the unplaced cards; existing placements are preserved. To arrange the week from scratch, choose **Return unlocked cards**.
- Select a card to map the week: **green** means a valid starting position, **red** means an occupied or blocked position, and **blue** marks its current position. All periods of multi-period sessions must fit. Red-slot tooltips explain the conflicts, including a teacher's lessons in other classes.
- Click a green slot to place a selected card, or drag it onto the timetable. Select a placed card to move it; drop it into the tray to unplace it. Double-click a card or choose **Details** to edit its day, period, or lock state.
- Lock sessions to preserve them during generation. Locked cards must be unlocked before being moved or returned to the tray.
- Undo and redo up to 40 timetable changes during this session. Editing school data or importing a project clears placement history.
- Inspect schedules by class, teacher, or room, with an overview for all entities.
- **Classes → All Classes** is the default timetable view. It shows one row per class, day groups across the top, and numbered periods within each day, with narrow break columns. Use **Fit width** to display the full week or adjust the workspace zoom for a closer view. Selecting or moving a card keeps this overview open and activates only its own class row. Individual-class views retain days as rows and periods as columns.
- Your project saves automatically in this browser. **Save project as** suggests `myTT_YYYYMMDD_hhmm.dtt` using the computer's local clock. Choose a folder and file name in Chrome or Edge. **Save** writes your changes to that same `.dtt` file. my TT remembers the file in the same browser profile after a refresh or restart. If the browser requests file permission, grant it for the saved file. Use **Save to existing file** to link a file saved before this update and keep your current timetable changes. Older TT `.json` backups open for conversion to `.dtt`. Browsers without direct file access download a copy through **Save project as**. You can also export scheduled sessions to CSV and print.
- Use the toolbar’s **Appearance** dropdown to choose Classic Blue, Deep Teal, Plum, Copper, or Dark Slate. The theme is remembered in this browser and applies to the workspace and print preview controls. Print templates keep their own colors.
- In Settings, **Save as sample** keeps a separate copy of the current timetable in this browser. **Load Sample** restores that saved copy, including the schedule and locked cards, or loads the included sample if you have yet to save one.
- Open `SSM-sample-project.dtt` from the toolbar. The sample contains the SSM course catalog, faculty, classes, rooms, and school settings. Add lesson assignments to build a timetable.
- Open **Print preview** to use **SSMIET TT Format**. Choose classes, teachers, or rooms and browse their sheets with **Previous** and **Next**. In **Header and semester**, choose **Odd** or **Even** to calculate **Year & Sem** for class names that start with a year, such as `II Mech`. Use **Shared class year** for sections whose names omit the year. This selection applies to the current print preview. Edit paper, header, card content, the course and faculty table, and signature labels in the preview. Use **Save template** to keep a design in this browser, **Download template** to save a portable copy, and **Open template** to load a copy. **Print / Save PDF** opens the browser print dialog for the selected timetable or group.

- Use **Print** on the main toolbar for the current timetable in the black-and-white **Default** layout. In **Print preview**, choose **Default** or **SSMIET TT Format**. Choose **Create template** to edit a copy of the current layout and save it under a new name.
- Teacher printouts show a course details table beneath the timetable when the template includes course details. It lists the course code, course, class, assigned hall, and scheduled teaching time. Breaks are excluded from the hours.
- Room printouts list the class, course code, course, faculty, and teaching time below the timetable. Total room utilization counts each occupied period once, including when classes share a room.
- SSMIET totals count each teaching period as one hour. The printed bell times still show the actual schedule.

## Scope

This is a working first version, not feature parity with aSc Timetables. The randomized constraint scheduler has a time budget and can return a partial timetable even if a full solution exists. Unscheduled sessions remain visible. It does not implement student-level elective groups, rotating weeks, substitution management, cloud synchronization, or direct aSc `.roz` import. A blank room means no fixed-room constraint; it does not assign an available room automatically. Browser data is local to a browser profile and origin; download backups before moving devices or clearing browser data. Download/import a backup to transfer data between local and hosted TT.

## Development and verification

No dependencies or build step. `dist` is the deployable application. Run `node --test tests/core.test.cjs tests/manual.test.cjs tests/print.test.cjs` for scheduler, clash checking, project validation, lock preservation, multiple-break timing and settings, CSV, selected-card mapping, manual placement, drag/drop event handling, undo/redo, zoom, and the class overview. The UI interaction tests execute the application's event handlers with a simulated document. The class overview and Add break control have also been checked in Chrome; native browser drag/drop was not exercised in that check. Run `node server.cjs` for a localhost-only static preview.

The compact ribbon/grid/card-tray arrangement follows the general desktop scheduling pattern shown in [aSc's official help](https://help.edupage.org/?lang_id=1&p=u1%2Fu3%2Fu65%2Ft528). TT uses its own code, icons, styling, and project data.

The Sites identity is retained in `.openai/hosting.json`. Source upload and private publication are pending user approval; no application source has been uploaded.
