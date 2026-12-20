# Publish only after approval

Run from PowerShell in the repository owner's session. The target is `internal-preview`. These commands leave the private evidence, account data and SQL review out of Git. Stop on any error or unexpected staged file. Review the staged diff before the final two commands.

```powershell
Set-Location -LiteralPath 'C:\ccb-india-main\project'
if ((git branch --show-current) -ne 'internal-preview') { throw 'Expected internal-preview' }
git status --short --branch
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) { throw 'Review existing staged changes first' }
git add -- app/notifications/actions.ts app/social/inbox/route.ts components/ccb/canonical-notifications.tsx components/ccb/consent-preview.tsx components/ccb/identity-workspace.tsx components/ccb/verified-workspace.tsx lib/foundation/auth.server.ts lib/foundation/reader.ts lib/foundation/workspace.server.ts lib/instagram/sharing-preview.ts lib/portfolio-sharing-controls.ts tests/f05-consent-preview.test.mjs tests/f05-session.test.mjs tests/workspace-resolution.test.mjs app/layout.tsx app/studio.css app/workspace.css app/refinement.css app/commercial/actions.ts app/social/actions.ts app/social/creators/route.ts lib/foundation/creator-directory.ts components/ccb/authenticated-workspace-pages.tsx components/ccb/authorized-connections.tsx components/ccb/authenticated-portfolio.tsx components/ccb/campaign-planning.tsx components/ccb/creator-discovery.tsx components/ccb/creator-profile.tsx components/ccb/instagram-commercial.tsx components/ccb/instagram-workspace.tsx components/ccb/use-social-refresh.ts components/ccb/workspace-guide.tsx components/ccb/sharing-preferences.tsx tests/f05-directory.test.mjs tests/sharing-preferences.test.mjs
if ($LASTEXITCODE -ne 0) { throw 'Staging failed' }
git diff --cached --check
if ($LASTEXITCODE -ne 0) { throw 'Fix the staged diff first' }
git diff --cached --stat
git diff --cached
git commit -m "Integrate migration 67 creator discovery, stabilize workspace sessions and preview creator consent"
if ($LASTEXITCODE -ne 0) { throw 'Commit failed' }
git push origin HEAD:refs/heads/internal-preview
```
