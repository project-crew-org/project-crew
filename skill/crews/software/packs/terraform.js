// Terraform: .tf files. The crew writes and checks Terraform; a person applies it.
"use strict";

module.exports = {
  id: "terraform",
  name: "Terraform",
  detect(ctx) {
    const tf = ctx.byName(/\.tf$/);
    if (!tf.length) return null;
    const dirs = [...new Set(tf.map((f) => ctx.rel(ctx.dirOf(f))))].sort();
    return {
      stack: `Terraform (${tf.length} files in ${dirs.length} folder${dirs.length === 1 ? "" : "s"})`,
      role: "infra",
      agentName: "terraform-infra",
      path: ".",
      commands: { check: "terraform fmt -check -recursive && terraform validate", test: ctx.has(/\.tftest\.hcl$/) ? "terraform test" : null },
      testPaths: ["**/tests/**", "**/*.tftest.hcl"],
      workRules: [
        "Write and check Terraform. Never apply, destroy, import or change state: a person does that through the team's pipeline.",
        "For every change, say which resources it adds, changes or destroys, and in which environment or workspace.",
        "Flag any change that replaces or destroys a resource, touches IAM, networking or data stores, or removes a lifecycle protection.",
      ],
      blockedCommands: [
        { command: "terraform apply", why: "Applying infrastructure is a person's decision, through the pipeline." },
        { command: "terraform destroy", why: "Destroying infrastructure is a person's decision." },
        { command: "terraform import", why: "Importing changes the state file." },
        { command: "terraform state rm", why: "State changes are made by a person." },
        { command: "terraform state mv", why: "State changes are made by a person." },
        { command: "terraform state push", why: "State changes are made by a person." },
        { command: "terraform state replace-provider", why: "State changes are made by a person." },
        { command: "terraform force-unlock", why: "Unlocking state can break someone else's run." },
        { command: "terraform taint", why: "Tainting forces a resource to be replaced." },
      ],
    };
  },
};
