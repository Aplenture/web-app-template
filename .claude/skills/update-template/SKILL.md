---
name: update-template
description: Brings this project to a newer version of the web app template. The project owner starts it.
argument-hint: "[version, such as 1.4.0]"
disable-model-invocation: true
---

# Update the template

Version given by the project owner: $ARGUMENTS. Without one, it is the newest.

1. **Run the script.** `npm run update:template -- <version>` creates a branch from `main`, applies the
   changes of the template without a commit, and prints the conflicts and the steps by hand. If it says
   that the project already has this version, tell the project owner and stop.
2. **Read this file again.** The update may have changed it.
3. **Resolve the conflicts.** Git marks the side of the template as "theirs".
   - Keep what the project needs, and take everything else from the template. Look at both changes with
     `git diff HEAD -- <file>` and `git diff <base>..refs/template/v<version> -- <file>`. The script
     prints `<base>`.
   - A file that the project has deleted on purpose stays deleted.
   - If the script says that the template has moved a file, make the change of the project in the new
     place, and delete the old file.
   - If the project needs its own change in a file of the template, tell the project owner that it
     belongs in the template.
4. **Install.** Run `npm install`. It completes `package-lock.json`, so never edit that file yourself.
5. **Follow the steps by hand** that the script printed. Skip a step if the project already meets it.
6. **Commit everything as one commit** with the message "Update the template to <version>". The checks
   use this commit to find later changes in files of the template.
7. **Finish.** Use `/finish-branch`. Fix failures in the files of the project, not in those of the
   template. Write into the description which conflicts you resolved and how, and that this branch has
   to be merged before other work starts.
