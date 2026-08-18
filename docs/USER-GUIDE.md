# Pixora — User Guide (Easy Version)

**Who is this for?** Anyone using Pixora — customers, photographers, or visitors who just want to browse.

**What is Pixora?** A website that helps people in **Sri Lanka** find photographers and book them for events (weddings, birthdays, etc.). Prices are shown in **Rs. (LKR)**. You pay the photographer **in person** (cash or bank transfer) — the website does **not** take card payments.

---

## 1. What can you do without logging in?

You can use Pixora like a shop window:

| You can… | You cannot… |
|----------|-------------|
| Open the home page and see photographers | Book a session |
| Filter by **district** (e.g. Colombo, Kandy) | See your booking history |
| Sort by price or rating | Manage a photographer profile |
| Open a photographer’s **profile page** (photos, packages, bio) | |

**Tip:** If you want to book someone, you need a **Customer** account (see Section 3).

---

## 2. The two types of accounts

When you **register**, you choose one role. You cannot be both at once with one email.

| Role | Best for… | After login you go to… |
|------|-----------|-------------------------|
| **Customer** | People who want to hire a photographer | Customer Dashboard |
| **Photographer** | People who offer photography services | Photographer Dashboard |

**Password rules:** At least **8 characters**. Use an email you check often — you need it to log in.

**District:** Pick where you are based (or where you mainly work). This helps customers find photographers near them.

---

## 3. How to create an account

1. Open **Register** (`register.html`).
2. Fill in: full name, email, password, district, and role (Customer or Photographer).
3. Click **Create Account**.
4. When you see success, go to **Login** and sign in with the same email and password.

If the email is already used, try logging in instead of registering again.

---

## 4. How to log in and log out

### Log in

1. Open **Login** (`login.html`).
2. Enter email and password.
3. Pixora sends you to the right dashboard:
   - Customer → `customer-dashboard.html`
   - Photographer → `photographer-dashboard.html`

### Log out

Use the **Logout** button on your dashboard. Your session ends on that device.

---

## 5. Customer guide — step by step

### 5.1 Find a photographer

1. Go to the **home page** (`index.html`).
2. Use the **district** dropdown if you want someone in a specific area.
3. Use **sort** (e.g. cheapest first) if you want.
4. Click a photographer card to open their **profile**.

### 5.2 Book a session

1. On the profile page, read their **packages** (name, description, price in Rs.).
2. Choose a package and pick an **event date** (must be today or in the future).
3. Click to book — if you are not logged in, you will be asked to log in first.
4. Your booking starts as **Pending**.

### 5.3 Check your bookings

1. Log in as a **Customer**.
2. Open **Customer Dashboard** → **My Bookings**.
3. Each booking shows status:

| Status | What it means |
|--------|----------------|
| **Pending** | Waiting for the photographer to accept or decline |
| **Confirmed** | Photographer accepted — arrange payment and details offline |
| **Declined** | Photographer said no — try another date or another photographer |

### 5.4 Update your profile

In the Customer Dashboard you can change things like your name or district (profile section). Keep your details accurate so photographers know who booked.

### 5.5 Deactivate your account (optional)

If you no longer want to use Pixora:

1. Log in → open account/settings area on the dashboard.
2. Choose **Deactivate account**.
3. You disappear from active use, but you can **reactivate within 30 days** by logging in again and confirming reactivation.
4. After 30 days, reactivation may no longer be possible — you would need a new account.

---

## 6. Photographer guide — step by step

### 6.1 Set up your public profile

After registering as **Photographer**:

1. Log in → **Photographer Dashboard**.
2. **Profile** tab: write a short **bio**, check your **name** and **district**.
3. Optional: upload a **profile photo** so customers recognize you.

Your public page is what customers see when they click your card on the home page.

### 6.2 Add service packages

In the **Packages** tab:

1. Add a **package name** (e.g. “Wedding Basic”).
2. Add a **description** (what is included).
3. Set **price in Rs.** (must be greater than zero).
4. Save — customers will see these on your profile.

You can edit or delete packages later.

### 6.3 Upload portfolio photos

In the **Portfolio** tab:

1. Choose image files (jpg, png, webp — typical photo formats).
2. Upload — they appear in a grid on your public profile.
3. Delete any photo you no longer want to show.

Good photos help customers trust your work.

### 6.4 Handle booking requests

In the **Bookings** tab:

| Action | When to use it |
|--------|----------------|
| **Accept** | You are free on that date and agree to the package |
| **Decline** | You are busy or cannot do that job |

When you **accept**, the customer sees **Confirmed**. Talk to them offline about payment (cash/bank) and meeting place.

When you **decline**, the customer sees **Declined**.

### 6.5 Deactivate your account (optional)

Same idea as customers: deactivate hides you from search (inactive photographers do not appear to customers). You can reactivate within **30 days** by logging in again.

---

## 7. Booking flow (both sides)

```mermaid
sequenceDiagram
  participant C as Customer
  participant P as Pixora website
  participant Ph as Photographer

  C->>P: Books package + date
  P->>Ph: Booking shows as Pending
  alt Photographer accepts
    Ph->>P: Confirm
    P->>C: Status = Confirmed
    C->>Ph: Pay offline / arrange shoot
  else Photographer declines
    Ph->>P: Decline
    P->>C: Status = Declined
  end
```

**Remember:** Pixora only tracks **whether** the booking was accepted. It does **not** process money.

---

## 8. Common problems (simple fixes)

| Problem | What to try |
|---------|-------------|
| “Invalid email or password” | Check spelling; caps lock; use the email you registered with |
| Cannot book | Log in as **Customer** first |
| Photographer not in search | They may have deactivated; try another district filter |
| Upload failed | File too large or wrong type — use a smaller jpg/png/webp |
| Account deactivated message | Use **Reactivate** on login if still within 30 days |
| Page cannot reach server | Website or API may be down — try again later or ask whoever hosts the project |

---

## 9. Pages quick reference

| Page | File | Who uses it |
|------|------|-------------|
| Home / search | `index.html` | Everyone |
| Register | `register.html` | New users |
| Login | `login.html` | Returning users |
| Photographer public profile | `photographer-profile.html` | Everyone |
| Customer dashboard | `customer-dashboard.html` | Customers |
| Photographer dashboard | `photographer-dashboard.html` | Photographers |

---

## 10. Privacy and safety tips (for students)

- Do not share your password with friends.
- Meet clients in safe, public places when discussing jobs.
- Pixora does not verify every user — treat offline payments carefully.
- Deactivating an account is reversible for 30 days; after that, data may stay in the database but the account cannot be restored through the website.

---

**Need more detail for a school report?** See [TECHNICAL-GUIDE.md](./TECHNICAL-GUIDE.md) for how the app is built behind the scenes.

**Print or submit as PDF:** Open [Pixora-Student-Documentation.html](./Pixora-Student-Documentation.html) in your browser → Print → Save as PDF (includes both user and technical guides).
