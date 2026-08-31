# Requirements Document

## Introduction

Should You Be Working? is a client-side, static web application (a small multi-page site) inspired by shouldideploy.today. The application answers the question "should you be working?" by evaluating the current time against a standard work schedule (09:00 to 17:00, Monday through Friday). When the current time falls within working hours, the application displays a humorous affirmative message. When the current time falls outside working hours, the application displays a derisive dismissive message. When the active timezone is a United Kingdom timezone, England & Wales bank holidays are treated as non-working days (like weekends), so the application reports out-of-hours for the whole of any such day. Above the message the application shows a human-readable timestamp line ("The time is HH:MM on a Monday. So.") in the active timezone, with a bank-holiday note when applicable. Users can request a new random message, change the timezone used for the working-hours evaluation, and change the visual theme (which defaults to the operating system's color-scheme preference and follows OS changes until the user chooses one). The browser tab reflects the resolved Yes/No answer via its title and favicon. Keyboard shortcuts let visitors request messages, pick Yes/No, confirm, and copy the share link. Users can also share a link that forces the answer to Yes or No; when the forced answer conflicts with the schedule (for example, the schedule says work but the forced answer is No), a distinct conflict message is shown. A second Help_Page at /needhelp offers work-life-balance recommendations. User preferences persist across visits.

## Glossary

- **System**: The Should You Be Working? client-side web application as a whole.
- **Schedule_Evaluator**: The component that determines whether the current time is within working hours based on the active timezone.
- **Message_Selector**: The component that selects a message from the appropriate message pool.
- **Message_Pool**: A predefined collection of phrases associated with a single working-hours state.
- **Affirmative_Pool**: The Message_Pool containing humorous affirmative phrases shown during working hours (for example, "Sadly yes." or "I'm afraid so.").
- **Dismissive_Pool**: The Message_Pool containing derisive dismissive phrases shown outside working hours (for example, "No you mug, log off.").
- **Working_Hours**: The interval from 09:00:00 inclusive to 17:00:00 exclusive on Monday, Tuesday, Wednesday, Thursday, and Friday, evaluated in the Active_Timezone. When the Active_Timezone is a UK_Timezone, England & Wales Bank_Holidays are excluded from Working_Hours (treated like weekends): the entire day is outside Working_Hours regardless of the time.
- **In_Hours_State**: The state in which the current time in the active timezone falls within Working_Hours.
- **Out_Of_Hours_State**: The state in which the current time in the active timezone falls outside Working_Hours.
- **Bank_Holiday**: An England & Wales public holiday on which time off is typically granted.
- **UK_Timezone**: The set of IANA timezones recognized as United Kingdom: Europe/London, Europe/Belfast, Europe/Guernsey, Europe/Jersey, Europe/Isle_of_Man, and the legacy aliases GB and GB-Eire.
- **Holiday_Provider**: The mechanism that supplies England & Wales Bank_Holiday dates, sourced from the GOV.UK bank-holidays API with a bundled static fallback.
- **Active_Timezone**: The timezone currently used by the Schedule_Evaluator to compute the current time.
- **Active_Theme**: The visual theme currently applied to the user interface.
- **Preference_Store**: The browser-based persistence mechanism (for example, localStorage) that retains user preferences across visits.
- **Display_Area**: The region of the user interface that presents the current message.
- **Forced_Answer**: A Yes or No answer supplied via the shared-link `answer` query parameter that overrides the schedule-derived answer for the session (or none when the parameter is absent or invalid).
- **Conflict_Pool**: A Message_Pool shown when the Forced_Answer disagrees with the schedule's state; there are two — one for schedule-says-work-but-forced-no, and one for schedule-says-rest-but-forced-yes.
- **Display_Mode**: The resolved choice of which Message_Pool to show, derived from the working-hours state and the Forced_Answer (Affirmative_Pool, Dismissive_Pool, or one of the two Conflict_Pools).
- **Share_Control**: The UI control that lets a visitor pick a Forced_Answer (Yes/No) and copy a shareable link carrying it.
- **Timestamp_Line**: The human-readable line shown above the question that states the current time and weekday in the Active_Timezone (for example, "The time is 14:30 on a Monday. So."), with the time and day emphasized, appending a bank-holiday note when the current day is an England & Wales Bank_Holiday in a UK_Timezone.
- **OS_Color_Scheme**: The operating-system-level light/dark color-scheme preference reported by the browser via the `prefers-color-scheme` media query.
- **Browser_Tab**: The browser tab presenting the application, whose title and favicon reflect the resolved Yes/No answer.
- **Help_Page**: The second static page served at the `/needhelp` route, offering work-life-balance recommendations and no working-hours logic.
- **Book_Recommendation**: A single recommended resource shown on the Help_Page, consisting of a title, an author, an outbound link, and an optional short blurb.

## Requirements

### Requirement 1: Determine Working-Hours State

**User Story:** As a visitor, I want the application to determine whether the current time is within a standard work schedule, so that the message I see reflects whether I should be working.

#### Acceptance Criteria

1. THE Schedule_Evaluator SHALL define Working_Hours as the interval from 09:00:00 inclusive to 17:00:00 exclusive in the Active_Timezone on Monday, Tuesday, Wednesday, Thursday, and Friday.
2. IF the current time in the Active_Timezone falls on a Monday, Tuesday, Wednesday, Thursday, or Friday at or after 09:00:00 and before 17:00:00, THEN THE Schedule_Evaluator SHALL report the In_Hours_State.
3. IF the current time in the Active_Timezone falls on a Monday, Tuesday, Wednesday, Thursday, or Friday before 09:00:00 or at or after 17:00:00, THEN THE Schedule_Evaluator SHALL report the Out_Of_Hours_State.
4. WHILE the current day in the Active_Timezone is Saturday or Sunday, THE Schedule_Evaluator SHALL report the Out_Of_Hours_State.
5. IF the Active_Timezone cannot be resolved, THEN THE Schedule_Evaluator SHALL report the Out_Of_Hours_State and SHALL retain a state indication showing that the timezone could not be determined.
6. WHILE the Active_Timezone is a UK_Timezone AND the current date in the Active_Timezone is an England & Wales Bank_Holiday, THE Schedule_Evaluator SHALL report the Out_Of_Hours_State regardless of the time of day.
7. WHERE the Active_Timezone is not a UK_Timezone, THE Schedule_Evaluator SHALL NOT apply Bank_Holiday adjustments.
8. THE System SHALL obtain England & Wales Bank_Holiday dates from the Holiday_Provider, using a bundled fallback set when the network source is unavailable, and SHALL continue operation without error if the source cannot be reached.
9. WHEN the System completes its initial render, THE Holiday_Provider SHALL refresh the Bank_Holiday dates from the network in the background, and IF the refreshed dates change the current day's working-hours state, THEN THE System SHALL re-render the Display_Area with a message from the pool corresponding to the updated state.

### Requirement 2: Display Initial Message on Load

**User Story:** As a visitor, I want to see a relevant message as soon as the page loads, so that I get an immediate answer without any interaction.

#### Acceptance Criteria

1. WHEN the System completes its initial render, THE Schedule_Evaluator SHALL evaluate the current working-hours state without any visitor interaction.
2. WHEN the System completes its initial render AND the Schedule_Evaluator reports the In_Hours_State, THE Message_Selector SHALL select one message from the Affirmative_Pool and THE System SHALL present the selected message in the Display_Area.
3. WHEN the System completes its initial render AND the Schedule_Evaluator reports the Out_Of_Hours_State, THE Message_Selector SHALL select one message from the Dismissive_Pool and THE System SHALL present the selected message in the Display_Area.
4. WHEN a message is selected during initial render, THE System SHALL present that message in the Display_Area within 1 second of the System completing its initial render, with exactly one message visible and no visitor interaction required.
5. IF the Schedule_Evaluator cannot report a working-hours state OR the corresponding Message_Pool contains no phrases during initial render, THEN THE System SHALL present a fallback message indicating the answer is unavailable in the Display_Area and SHALL continue operation without leaving the Display_Area empty.

### Requirement 3: Select Messages from State-Appropriate Pools

**User Story:** As a visitor, I want each message to match whether I should be working, so that the answer is consistent with the current time.

#### Acceptance Criteria

1. THE Affirmative_Pool SHALL contain at least three distinct affirmative phrases.
2. THE Dismissive_Pool SHALL contain at least three distinct dismissive phrases.
3. WHEN the Schedule_Evaluator reports the In_Hours_State, THE Message_Selector SHALL select a message at random from the Affirmative_Pool.
4. WHEN the Schedule_Evaluator reports the Out_Of_Hours_State, THE Message_Selector SHALL select a message at random from the Dismissive_Pool.
5. THE System SHALL present exactly one message in the Display_Area at a time.
6. THE Affirmative_Pool and the Dismissive_Pool SHALL share no common phrase.

### Requirement 4: Request a New Message

**User Story:** As a visitor, I want to trigger a new message by pressing the spacebar or clicking the page, so that I can cycle through the phrases.

#### Acceptance Criteria

1. WHEN the visitor presses the spacebar, THE Schedule_Evaluator SHALL re-evaluate the current working-hours state and THE Message_Selector SHALL select a new message from the pool corresponding to the reported state.
2. WHEN the visitor clicks anywhere on the page, THE Schedule_Evaluator SHALL re-evaluate the current working-hours state and THE Message_Selector SHALL select a new message from the pool corresponding to the reported state.
3. WHEN a new message is selected, THE System SHALL replace the message in the Display_Area with the newly selected message within 500 milliseconds.
4. WHERE the selected pool contains more than one phrase, THE Message_Selector SHALL select a message that differs from the currently displayed message.
5. WHERE the selected pool contains exactly one phrase, THE Message_Selector SHALL retain the currently displayed phrase.

### Requirement 5: Change Timezone

**User Story:** As a visitor, I want to change the timezone, so that the working-hours check reflects my location.

#### Acceptance Criteria

1. THE System SHALL provide a control that allows the visitor to select the Active_Timezone from a list of supported timezones, where the supported list consists of the named timezones defined in the IANA Time Zone Database.
2. WHEN the visitor selects a timezone, THE System SHALL set the Active_Timezone to the selected timezone.
3. WHEN the Active_Timezone changes, THE Schedule_Evaluator SHALL re-evaluate the current working-hours state within 1 second.
4. WHEN the Schedule_Evaluator completes re-evaluation of the working-hours state, THE System SHALL present a message selected from the pool corresponding to the re-evaluated state.
5. IF no timezone has been selected by the visitor, THEN THE System SHALL set the Active_Timezone to the timezone reported by the visitor's browser.
6. IF no timezone has been selected by the visitor and the visitor's browser does not report a timezone, THEN THE System SHALL set the Active_Timezone to Coordinated Universal Time (UTC).

### Requirement 6: Change Theme

**User Story:** As a visitor, I want to change the visual theme, so that I can view the application in my preferred appearance.

#### Acceptance Criteria

1. THE System SHALL provide at least two selectable themes, including a light theme and a dark theme.
2. THE System SHALL provide a control that allows the visitor to select the Active_Theme (currently a top-right sun/moon toggle button that flips between the light and dark themes).
3. WHEN the visitor selects a theme, THE System SHALL apply the selected theme to the entire user interface as the Active_Theme within 1 second.
4. IF no theme has been selected by the visitor and no valid saved theme exists in the Preference_Store, THEN THE System SHALL apply as the default Active_Theme the theme matching the OS_Color_Scheme (dark when the OS prefers dark, otherwise light), falling back to the light theme when the OS_Color_Scheme is unavailable or inconclusive.
5. WHILE the visitor has neither selected a theme this session nor has a valid saved theme in the Preference_Store, WHEN the OS_Color_Scheme changes, THE System SHALL update the Active_Theme to match the new OS_Color_Scheme.
6. WHEN the visitor selects a theme OR a valid saved theme exists in the Preference_Store, THE System SHALL treat that as the visitor's chosen theme so that subsequent OS_Color_Scheme changes SHALL NOT override the Active_Theme.
7. WHEN a page loads, THE System SHALL apply the resolved theme (the valid saved theme when present, otherwise the theme matching the OS_Color_Scheme) to the root element before first paint, so that navigating between pages does not produce a flash of the wrong theme.

### Requirement 7: Persist User Preferences

**User Story:** As a returning visitor, I want my timezone and theme choices remembered, so that I do not have to reconfigure the application on each visit.

#### Acceptance Criteria

1. WHEN the visitor selects a timezone, THE System SHALL save the selected timezone to the Preference_Store within 1 second of the selection.
2. WHEN the visitor selects a theme, THE System SHALL save the selected theme to the Preference_Store within 1 second of the selection.
3. IF a save to the Preference_Store fails, THEN THE System SHALL retain the previously stored preference value, keep the current selection active for the session, and display an indication that the preference could not be saved.
4. WHEN the System finishes loading AND a valid saved timezone exists in the Preference_Store, THE System SHALL set the Active_Timezone to the saved timezone within 2 seconds of load completion.
5. WHEN the System finishes loading AND a valid saved theme exists in the Preference_Store, THE System SHALL apply the saved theme as the Active_Theme within 2 seconds of load completion.
6. IF a saved timezone or saved theme value read from the Preference_Store is missing or invalid, THEN THE System SHALL apply the default timezone (UTC) or the default theme respectively — the default theme being the theme matching the OS_Color_Scheme, falling back to light when the OS_Color_Scheme is unavailable or inconclusive (see Requirement 6.4) — and continue operation.
7. IF the Preference_Store is unavailable, THEN THE System SHALL apply the default timezone (UTC) and default theme (light) and continue operation.

### Requirement 8: Share a Forced Answer via Link

**User Story:** As a visitor, I want to share a link that forces the answer to Yes or No, so that I can tell a friend whether they should be working regardless of what their schedule says.

#### Acceptance Criteria

1. WHEN the System loads AND the URL contains an `answer` query parameter whose value is `yes` or `no` (matched case-insensitively), THE System SHALL set the Forced_Answer to that value for the session.
2. IF the URL contains no `answer` query parameter, OR the `answer` parameter's value is neither `yes` nor `no` (case-insensitively), THEN THE System SHALL treat the Forced_Answer as none and apply no override.
3. WHILE the Forced_Answer is none, THE System SHALL derive the Display_Mode from the working-hours state alone: the In_Hours_State SHALL show a message from the Affirmative_Pool and the Out_Of_Hours_State SHALL show a message from the Dismissive_Pool.
4. WHILE the Forced_Answer is `yes` AND the Schedule_Evaluator reports the In_Hours_State, THE System SHALL show a message from the Affirmative_Pool (the Forced_Answer agrees with the schedule).
5. WHILE the Forced_Answer is `no` AND the Schedule_Evaluator reports the Out_Of_Hours_State, THE System SHALL show a message from the Dismissive_Pool (the Forced_Answer agrees with the schedule).
6. WHILE the Forced_Answer is `no` AND the Schedule_Evaluator reports the In_Hours_State, THE System SHALL show a message from the schedule-says-work-but-forced-no Conflict_Pool.
7. WHILE the Forced_Answer is `yes` AND the Schedule_Evaluator reports the Out_Of_Hours_State, THE System SHALL show a message from the schedule-says-rest-but-forced-yes Conflict_Pool.
8. WHILE a Forced_Answer is set, THE System SHALL retain that Forced_Answer across new-message requests (spacebar or click) and timezone changes for the remainder of the session, re-deriving the Display_Mode from the re-evaluated state and the retained Forced_Answer on each such event.
9. THE Share_Control SHALL provide a Yes toggle and a No toggle, each presented in one of three visual states: neutral on load when no answer is chosen, selected when it is the chosen answer, and not-selected when the other toggle is the chosen answer.
10. WHEN the visitor selects the Yes toggle or the No toggle, THE System SHALL set the Forced_Answer to the corresponding value and update the Display_Area with a message from the pool for the newly resolved Display_Mode.
11. WHEN the visitor activates the Share control AND a Forced_Answer is selected, THE System SHALL copy the current URL, with its `answer` query parameter set to the chosen answer, to the clipboard and SHALL show a transient confirmation ("Copied to clipboard") that is dismissed automatically after a few seconds.
12. IF the visitor activates the Share control while no Yes or No answer is selected, THEN THE System SHALL prompt the visitor to pick Yes or No first and SHALL NOT copy anything to the clipboard.
13. IF the clipboard is unavailable when the visitor activates the Share control, THEN THE System SHALL surface the shareable link for manual copying and SHALL continue operation without surfacing an error.

### Requirement 9: Reflect the Answer in the Browser Tab

**User Story:** As a visitor, I want the browser tab to reflect whether I should be working, so that I can see the answer at a glance even when the tab is not focused.

#### Acceptance Criteria

1. WHEN the System resolves a Display_Mode of AFFIRMATIVE or CONFLICT_NO_BUT_YES, THE System SHALL set the Browser_Tab title to "Yes — Should you be working?".
2. WHEN the System resolves a Display_Mode of DISMISSIVE or CONFLICT_SHOULD_BUT_NO, THE System SHALL set the Browser_Tab title to "No — Should you be working?".
3. WHEN the System resolves the answer to Yes, THE System SHALL set the Browser_Tab favicon to a generated icon depicting a green check.
4. WHEN the System resolves the answer to No, THE System SHALL set the Browser_Tab favicon to a generated icon depicting a red cross.
5. WHEN the System renders on any occasion (initial load, new-message request, timezone change, or Bank_Holiday refresh), THE System SHALL update the Browser_Tab title and favicon to reflect the currently resolved answer.
6. IF a drawing surface for generating the favicon is unavailable, THEN THE System SHALL set the Browser_Tab title as usual, SHALL skip the favicon update, and SHALL continue operation without surfacing an error.

### Requirement 10: Help Page

**User Story:** As a visitor who is overworking, I want a page of work-life-balance recommendations, so that I can find resources to help me step back.

#### Acceptance Criteria

1. THE main page SHALL provide a control that links to the Help_Page at the `/needhelp` route.
2. THE Help_Page SHALL list at least one Book_Recommendation (currently five), each rendered with its title, author, and, when present, its short blurb.
3. THE Help_Page SHALL render each Book_Recommendation's outbound link so that activating it opens the linked resource in a new browser tab safely (using `rel="noopener noreferrer"`).
4. THE Help_Page SHALL provide the same theme toggle as the main page, and the Active_Theme SHALL be shared and persist across the main page and the Help_Page via the same Preference_Store key.
5. THE Help_Page SHALL provide a Back control that returns the visitor to the main page ("/").
6. THE Help_Page SHALL NOT perform any working-hours evaluation, message selection, or Forced_Answer logic.

### Requirement 11: Show the Current Time

**User Story:** As a visitor, I want to see the current time and day above the question, so that I have context for the answer and can tell which timezone is being used.

#### Acceptance Criteria

1. WHEN the System renders, THE System SHALL display the Timestamp_Line above the question, stating the current time (24-hour) and full weekday in the Active_Timezone, with the time and the day emphasized in bold.
2. WHEN the System renders the Timestamp_Line, THE System SHALL compute the time and weekday in the Active_Timezone.
3. WHILE the Active_Timezone is a UK_Timezone AND the current date in the Active_Timezone is an England & Wales Bank_Holiday, THE System SHALL append a note to the Timestamp_Line indicating that the day is a bank holiday, with the words "bank holiday" underlined.
4. IF the Active_Timezone cannot be resolved, THEN THE System SHALL display the fallback Timestamp_Line "The time is unknown. So.".
5. WHEN the System completes its initial render, changes the Active_Timezone, presents a new message, or refreshes Bank_Holiday dates, THE System SHALL update the Timestamp_Line to reflect the current instant and Active_Timezone.
6. WHILE the page remains open, THE System SHALL update the Timestamp_Line on a recurring minute tick (approximately every 60 seconds) so that the displayed time stays current without visitor interaction.

### Requirement 12: Keyboard Shortcuts

**User Story:** As a visitor, I want keyboard shortcuts for the main actions, so that I can operate the application without a pointer.

#### Acceptance Criteria

1. WHEN the visitor presses the spacebar, THE System SHALL request a new message and SHALL prevent the default page scroll.
2. WHEN the visitor presses the Left Arrow key, THE System SHALL select the Yes Forced_Answer (equivalent to activating the Yes toggle).
3. WHEN the visitor presses the Right Arrow key, THE System SHALL select the No Forced_Answer (equivalent to activating the No toggle).
4. WHEN the visitor presses the Enter key AND the currently focused element is the Yes toggle, the No toggle, or the Share control, THE System SHALL confirm that focused control's action and SHALL take no other action.
5. WHILE no Yes/No/Share control is focused, WHEN the visitor presses the Enter key, THE System SHALL take no default action.
6. WHEN the visitor presses the "C" key (upper or lower case) without a Ctrl, Meta, or Alt modifier held AND focus is not within an INPUT, TEXTAREA, or SELECT element, THE System SHALL copy the share link, behaving exactly as activating the Share control does (including prompting the visitor to pick Yes or No first when no Forced_Answer is selected).
