# Land-Rental — land marketplace

Land-Rental is a full-stack land-rental marketplace for finding and contacting land owners.

## Run in VS Code

1. Open the project folder in VS Code.
2. Install Node.js 20 or newer.
3. In the VS Code terminal run:

   ```powershell
   npm install
   Copy-Item .env.example .env
   npm run dev
   ```

4. Open `http://localhost:5173`. The Express API runs at `http://localhost:4000`.

The SQLite database is created at `server\data\lrental.sqlite`. Existing databases are migrated automatically; user accounts, land, wishlists, site visit requests, profiles, inquiries and chat messages persist between restarts.

## Sign in

- Admin: `http://localhost:5173/admin/login`
- Demo email: `admin.land.rental.demo@gmail.com`
- Demo password: `Admin@123`
- Admin signup: open `/admin/login` and choose **Create an admin account**. Set a private `ADMIN_SIGNUP_KEY` of at least 24 characters in `.env`, then restart the server; share this invitation code only with people allowed to create admin accounts.
- Renters: create an account at `/register` with an email ending in `@gmail.com` and a password of at least 8 characters.

Choose **Admin** or **Renter / User** on the shared sign-in screen before entering credentials. The demo admin email is `admin.land.rental.demo@gmail.com`. Change `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `JWT_SECRET` in `.env` before sharing the app. The former local demo admin account is migrated to the Gmail demo ID at startup, preserving its password.

## Features

- Admin creates and edits land-only listings (agriculture, residential land, orchard, commercial or recreation) with area, location, monthly price, photo upload/image URL, land benefits, owner name and owner Gmail. Unsupported property categories are rejected.
- Listing detail pages show a photo gallery, map, availability, amenities, and owner contact options. Admin can upload a cover image and up to four additional gallery photos (2 MB each).
- Search by area/city, category, price range, area range, availability and amenities; sort by newest, price or land size. Several matching lands appear together. **Show another mix** shuffles database listings. Newly added listings persist and become discoverable.
- Renters can save favorite lands to a persistent wishlist, compare up to three listings, request and cancel future site visits, send inquiries, email the listed owner directly, or open a persistent in-app chat. The renter dashboard shows wishlist items, visit requests and inquiry history.
- The in-app chat is listing-specific. Because owners are entered as contact details rather than given accounts, chat replies are handled from the admin owner-inbox as the owner's representative. The owner's Gmail is available to signed-in renters for direct email.
- Renter profiles are private by default. Each renter can opt in to sharing their name, phone, city or bio. Account email is never included in the shared profile; wishlist and personal inquiry history are private.
- Responsive layouts for phones, tablets, laptops and desktops, with a mobile navigation menu, theme toggle, SQLite storage and REST API.
- Nine frontend lab practicals at `/practicals`.

## Production

```powershell
npm run build
npm start
```

The production server serves the built website and API on port `4000`. Before deployment, set a strong random `JWT_SECRET`, update administrator credentials, and use HTTPS. This academic demo does not include Gmail verification, email delivery, password recovery, or payment processing.
