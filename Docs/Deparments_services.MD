# A-01 — Department service

Task A-01 from `TASKS.md`. Est 0.5 day.

## Why we need it

The site asks for the branch in free text. So the database now holds many
spellings: `CSE`, `C.S.E.`, `Computer Science`, `computer science and engg`.
The email filters and the analytics need one value per student.

A "service" is one file that holds this logic. Many parts of the backend can
call it. Each part then gives the same answer.

## The 10 codes

```text
CSE, EE, ECE, EIE, CE, ME, CHE, MBA, OTHER, UNKNOWN
```

- `OTHER` = a real student from a group outside the list, for example Mathematics.
- `UNKNOWN` = no data at all.

## Files

`src/services/departments.ts` | New. The list, the labels, the normaliser and the email helper.

## What each part does

### `DEPARTMENTS` and `Department`

A fixed list of the 10 codes. `Department` is a TypeScript type, so a wrong
code is an error before the code runs.

### `DEPARTMENT_LABELS`

The full name for each code. The admin screens show "Computer Science and
Engineering" and store `CSE`.

### `normaliseDepartment(value)`

Turns any text into one code. It runs four steps, in this order:

1. Empty text → `UNKNOWN`.
2. The whole text is a short code (`cse`) → `CSE`.
3. A full word is inside the text (`computer science`) → `CSE`.
4. One word is a short code (`b.tech cse`) → `CSE`.
5. Nothing matched → `OTHER`.

The order matters. `Electronics and Instrumentation` matches
`instrumentation` first, so it is `EIE`, not `ECE`.

The word check uses a regex, `\bme\b`. This reads a word, not letters inside
another word. So `Management` does **not** match `me`.

Before the checks it lowercases the text and changes every non-letter to a
space. So `B.Tech, CSE.` becomes `b tech cse`.

### `deriveDepartmentFromEmail(email)`

Checks the part after `@` only, for example `@cse.nits.ac.in` → `CSE`. It never
guesses from the name before `@`. A gmail address gives `UNKNOWN`.

### `isDepartment(value)`

A small check: is this value one of the 10 codes? The API can use it to reject
a bad filter value.
