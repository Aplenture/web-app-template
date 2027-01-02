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

For the actions permissions, choose **Allow (your name), and select non-(your name), actions and reusable
workflows**. Then check only **Allow actions created by GitHub** below it, and save. GitHub shows the
settings for forks only in the kind of repository that the table names.

Keep the title that GitHub proposes for a merge commit, because the next version depends on the branch
name in it.

Merge commits matter because the other methods write new commits. A branch that builds on another one
would then end in conflicts.

Give write access only to people you trust with every password of the project. GitHub lets everyone with
write access read them through a workflow.

### Protect `main` if you like

This is optional. It stops everyone with write access, including tools such as Claude, from overwriting
or deleting the history of `main` by mistake. Strangers cannot push to your repository in any case. It
does not protect the FTPS password either, because a workflow in any other branch can read it.

GitHub offers it for public repositories, and for private ones only with a paid plan. Open **Settings**,
**Rules**, **Rulesets**, and create a branch ruleset:

1. Set the enforcement status to **Active**, and leave the bypass list empty.
2. As the target, choose only the default branch. The deploy has to overwrite the branch `deploy-state`,
   and GitHub has to delete merged branches.
3. Check only **Restrict deletions** and **Block force pushes**.

Do not switch on any of these rules, neither here nor in the older branch protection rules:

| Rule                                    | Problem                                                       |
| --------------------------------------- | ------------------------------------------------------------- |
| Require a pull request before merging   | The release workflow pushes its commit directly to `main`     |
| Require status checks to pass           | GitHub starts no CI for the commit of a release               |
| Require signed commits                  | The commit of a release is not signed                         |
| Restrict updates, also as "Lock branch" | It refuses the commit of a release                            |
| Require linear history                  | It forbids the merge commits that the version numbers rely on |

## 3. Allow Claude its own branch names

Skip this if you do not use projects in Claude. A Claude thread starts with a branch name such as
`claude/...` and uses another one only with permission. Add this to the instructions of your project in
Claude:

> You may push branches under other names than the preset `claude/...` branch. I open pull requests
> myself.

## 4. Publish the first release

A new project has the version 0.0.0. When your app is ready for visitors, publish 0.1.0 or 1.0.0, as the
section "Releases" in `README.md` describes.

## 5. Switch on the deploy

Without this step, everything else works, but nothing is uploaded to a web server. You need a web server
with FTPS, which almost every web host offers.

1. Create an FTPS account at your web host that can write only to the folder of this website. Use it for
   nothing else. If its password ever leaks, you only have to change it.
2. In your repository, open **Settings**, **Secrets and variables**, **Actions**. Add these values under
   **Secrets**:

   | Secret          | Value                                             |
   | --------------- | ------------------------------------------------- |
   | `FTPS_SERVER`   | The name of the server, such as `ftp.example.com` |
   | `FTPS_USER`     | The user name                                     |
   | `FTPS_PASSWORD` | The password                                      |

3. Add the variable `DEPLOY` with the value `on` on the same page under **Variables**.
4. Open **Actions**, **Deploy**, and click **Run workflow**. The first run uploads everything.

Write `FTPS_SERVER` without `https://` or `ftp://` in front, and without spaces or a line break. Use the
server name from the documentation of your web host, because the certificate of the server has to contain
it. If the account does not start in the folder of the website, add the folder, as in
`ftp.example.com/httpdocs`. If your web host names port 990, add it, as in `ftp.example.com:990`.

Switch on HTTPS for the website at your web host before the first visitors come. Browsers treat the
addresses with `http://` and `https://` as two websites, so visitors lose their stored data if you change
it later.

The deploy changes only files that it has uploaded itself. But it replaces a file with the same name, such as an
`index.html` in the top folder, so start with an empty folder.

## Costs on GitHub

GitHub Actions are free in public repositories. Private repositories of a free account share a monthly
amount of free computing time. Without a payment method, GitHub stops the workflows when it is used up.
With one, set a budget that stops the usage, so that there are no surprise costs.

Every push uses a few minutes for the checks. With the deploy switched on, every push and every deleted
branch uses at least two more.
