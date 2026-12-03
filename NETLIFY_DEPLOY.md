# Sihatkah — Production deployment (Vercel)

**Public URL: https://sihatkah.vercel.app**

## Republish after code changes (from vitalens/dist):
  npx vercel deploy --prod --yes
Or simply: npx vercel --prod --yes (deploys the current folder)

## Notes
- No Powered-by badge on Vercel.
- HTTPS globally: camera + mic work on Android Chrome / iOS Safari.
- Auth: add https://sihatkah.vercel.app to Supabase Auth -> URL Configuration
  (Site URL + Redirect URLs) so password-reset emails open the deployed site.
- The old Netlify site (sihatkah-app.netlify.app) can be deleted or ignored.
