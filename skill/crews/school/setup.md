# Setting up a school study crew

How `/crew-setup` goes for a study folder. It replaces steps 2 to 4 and step 7 of the kit's setup command. The plan, the approval and the checks (steps 5 and 6) stay the same.

## Read the folder

Run detection as usual and keep `brain` and `crewTypes`. Look at file and folder names to see which subjects are there. Don't read the files: `/crew-start` does that with the student.

## The spec

Write these fields and nothing else:

| Field | Value |
|---|---|
| `crewType` | `school` |
| `projectName` | The folder's name |
| `domain` | One line, for example "High school study" |
| `brainDir` | `brain.dir` from detection |
| `adopt` | `brain.adopt` from detection |
| `me` | `{ "id": "<first name, lower case>", "name": "<name>" }`, from git, or asked in one line when git has no name |

Leave out the roster, the stack, the sources, the commands and the protected branches: the school crew brings its own members and needs none of the others.

## The plan, in a few lines

- What is written and where, as for any crew.
- The crew: the main session as the study partner, `crew-materials` and `crew-examiner`.
- The house rules, in one line: finished work is allowed and answers are direct, and where to change that (`<brainDir>/current/conventions/how-we-study.md`).

## After applying

Tell the person, in at most 8 lines: the crew is set up, start a new session, then run `/crew-start` so the crew learns the subjects and what is coming up. Mention the house rules file once more, since a parent or teacher may want to change it.
