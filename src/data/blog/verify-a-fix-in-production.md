---
title: "Check that your fix reached production"
description: "Follow a fix from the reviewed commit to the build and the workload that's actually running."
date: "2026-12-04"
topic: "Code to cloud"
draft: false
---

A dependency fix is merged. The ticket closes. The running container might still be on yesterday's image, and one of the replicas could stay there through a partial rollout.

Open the deployment and see what it's running.

## Record what the check covered

Keep the commit SHA, the lockfile path and the assessment result together. A scan that stopped early leaves a different trail from one that finished. Save that state so whoever picks up the ticket can see where coverage ends.

Then pin down the image digest produced from the reviewed revision. If you use signed build attestations, keep the attestation with the revision and digest so a reviewer can check the link later.

## Look at the running copies

Pull current workload evidence for the deployment you care about. Compare its running image digests to the build you expect. If two of three replicas moved, write down which one didn't and keep the fix open while the rollout finishes. Capture fresh evidence once the last replica moves.

[Read the Zasp code-to-cloud workflow.](https://zasp.docs.buildwithfern.com/code-to-cloud)
