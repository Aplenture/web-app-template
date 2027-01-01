# Setup

This guide is for you, the owner of a new project. You go through it once. Claude cannot change these
settings, because its GitHub app may only read them.

## 1. Create the project

On the page of the template, choose **Use this template** and then **Create a new repository**. It can be
public or private. Then start `/new-project` in Claude. It asks for the name and the other settings of
your app, and prepares the first pull request.

## 2. Change the settings on GitHub

GitHub does not copy settings from the template. You find all of them in your repository under
**Settings**.

| Page                   | Setting                                                  | Value                                   | For                  |
| ---------------------- | -------------------------------------------------------- | --------------------------------------- | -------------------- |
| General, Pull Requests | Allow merge commits                                      | On, and the other two merge methods off | All repositories     |
| General, Pull Requests | Automatically delete head branches                       | On                                      | All repositories     |
| Actions, General       | Actions permissions                                      | Only actions created by GitHub          | All repositories     |
| Actions, General       | Require actions to be pinned to a full-length commit SHA | On                                      | All repositories     |
| Actions, General       | Approval for running fork pull request workflows         | All external contributors               | Public repositories  |
| Actions, General       | Run workflows from fork pull requests                    | Off                                     | Private repositories |
| Advanced Security      | Dependabot alerts                                        | On                                      | All repositories     |

Keep the title that GitHub proposes for a merge commit, because the next version depends on the branch
name in it.

Merge commits matter because the other methods write new commits. A branch that builds on another one
would then end in conflicts.

Give write access only to people you trust with every password of the project. GitHub lets everyone with
write access read them through a workflow.

Do not protect `main` with a rule that requires a pull request. The release workflow could then not
push its commit.

## 3. Allow Claude its own branch names

Skip this if you do not use projects in Claude. A Claude thread starts with a branch name such as
`claude/...` and uses another one only with permission. Add this to the instructions of your project in
Claude:

> You may push branches under other names than the preset `claude/...` branch. I open pull requests
> myself.

## 4. Publish the first release

A new project has the version 0.0.0. When your app is ready for visitors, publish 0.1.0 or 1.0.0, as the
section "Releases" in `README.md` describes.

## Costs on GitHub

GitHub Actions are free in public repositories. Private repositories of a free account share a monthly
amount of free computing time. Without a payment method, GitHub stops the workflows when it is used up.
With one, set a budget that stops the usage, so that there are no surprise costs.
