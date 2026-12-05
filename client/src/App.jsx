import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { api, money } from './api.js';

const fallbackImage = 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85';

function Header() {
  const { user, signOut } = useAuth();
  const [dark, setDark] = useState(localStorage.getItem('lrental_theme') === 'dark');
  const navigate = useNavigate();

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('lrental_theme', next ? 'dark' : 'light');
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
  }

  return (
    <header className="site-header">
      <Link to="/" className="brand"><span className="brand-mark">L</span>Land-Rental<span className="brand-dot">.</span></Link>
      <nav className="main-nav" aria-label="Main navigation">
        <Link to="/#listings">Explore land</Link>
        <Link to="/practicals">Lab practicals</Link>
        {user?.role === 'user' && <Link to="/dashboard">My space</Link>}
        {user?.role === 'user' && <Link to="/profile">My profile</Link>}
        {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
      </nav>
      <div className="header-actions">
        <button className="icon-button" onClick={toggleTheme} aria-label="Toggle color theme">{dark ? '☼' : '☾'}</button>
        {user ? (
          <>
            <span className="header-name">Hi, {user.name.split(' ')[0]}</span>
            <button className="button button-outline button-small" onClick={() => { signOut(); navigate('/'); }}>Sign out</button>
          </>
        ) : (
          <>
            <Link className="header-login" to="/login">Log in</Link>
            <Link className="button button-dark button-small" to="/register">Get started <span aria-hidden="true">↗</span></Link>
          </>
        )}
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <Link to="/" className="brand"><span className="brand-mark">L</span>Land-Rental<span className="brand-dot">.</span></Link>
      <span>Good ground. Good beginnings.</span>
      <Link to="/admin/login">Admin access</Link>
    </footer>
  );
}

function ListingCard({ listing, saved = false, onFavorite }) {
  const { user } = useAuth();
  const [favorite, setFavorite] = useState(saved);
  const [error, setError] = useState('');

  async function toggleFavorite(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!user) {
      window.location.href = '/login';
      return;
    }
    try {
      if (favorite) await api(`/favorites/${listing.id}`, { method: 'DELETE' });
      else await api(`/favorites/${listing.id}`, { method: 'POST' });
      setFavorite(!favorite);
      onFavorite?.(listing.id, !favorite);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <article className="listing-card">
      <Link to={`/listings/${listing.id}`} className="listing-link">
        <div className="listing-image-wrap">
          <img className="listing-image" src={listing.image_url || fallbackImage} alt={listing.title} />
          <span className="image-tag">{listing.land_use}</span>
        </div>
        <div className="listing-body">
          <div className="listing-location"><span>⌖</span> {listing.location}</div>
          <h3>{listing.title}</h3>
          <div className="listing-meta"><span>{listing.area_acres} acres</span><span className="meta-dot">·</span><span>Flexible lease</span></div>
          <div className="listing-price">{money(listing.monthly_price)}<small> / month</small><span className="card-arrow">↗</span></div>
        </div>
      </Link>
      <button className={`favorite-button ${favorite ? 'is-favorite' : ''}`} onClick={toggleFavorite} aria-label={favorite ? 'Remove from saved land' : 'Save land'} title={error || (favorite ? 'Remove saved listing' : 'Save listing')}>{favorite ? '♥' : '♡'}</button>
    </article>
  );
}

function HomePage() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [useType, setUseType] = useState('All types');

  async function loadListings(nextSearch = search, nextUse = useType) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (nextSearch) params.set('search', nextSearch);
      if (nextUse !== 'All types') params.set('use', nextUse);
      const data = await api(`/listings?${params.toString()}`);
      setListings(data.listings);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadListings('', 'All types'); }, []);

  function submitSearch(event) {
    event.preventDefault();
    loadListings();
  }

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> A better way to find your ground</div>
          <h1>Land for your<br /><em>next big thing.</em></h1>
          <p>From a first harvest to a fresh start. Find flexible land leases that make room for what you want to grow.</p>
          <a className="button button-dark hero-button" href="#listings">Explore available land <span>↓</span></a>
          <div className="hero-proof"><div className="avatar-stack"><span>R</span><span>A</span><span>M</span></div><div><strong>Good things start somewhere.</strong><small>Find a place to begin.</small></div></div>
        </div>
        <div className="hero-visual">
          <img src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1500&q=90" alt="Golden light over open green fields" />
          <div className="hero-image-note"><span className="note-spark">✳</span><span>More than land.<br /><strong>A place to begin.</strong></span></div>
          <div className="hero-image-index">01 <span>/</span> 04</div>
        </div>
        <div className="hero-side-label">LAND THAT LEAVES ROOM TO GROW</div>
      </section>

      <section className="search-section" id="listings">
        <div className="section-heading">
          <div><span className="eyebrow">THE LAND LIBRARY</span><h2>Find a place that fits.</h2></div>
          <p>A little more space for the plans you can't stop thinking about.</p>
        </div>
        <form className="search-bar" onSubmit={submitSearch}>
          <label className="search-field"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by area, city or land type" aria-label="Search listings by area" /></label>
          <label className="select-field"><span>LAND TYPE</span><select value={useType} onChange={(event) => { setUseType(event.target.value); loadListings(search, event.target.value); }}><option>All types</option><option>Agriculture</option><option>Orchard</option><option>Commercial</option><option>Recreation</option></select></label>
          <button className="button button-green search-submit" type="submit">Find land <span>↗</span></button>
        </form>
        <div className="results-top"><span>{loading ? 'Finding available land…' : `${listings.length} ${listings.length === 1 ? 'place' : 'places'} to begin`}</span><button className="shuffle-button" onClick={() => loadListings()} type="button">Show another mix ↻</button></div>
        {error && <div className="notice notice-error">{error}</div>}
        {loading ? <div className="loading-grid">{[1, 2, 3].map((item) => <div className="skeleton" key={item} />)}</div> : listings.length ? (
          <div className="listing-grid">{listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}</div>
        ) : <div className="empty-state"><span>↗</span><h3>No land found just yet.</h3><p>Try a different search or explore all available land.</p><button className="button button-outline" onClick={() => { setSearch(''); setUseType('All types'); loadListings('', 'All types'); }}>Clear filters</button></div>}
      </section>

      <section className="manifesto">
        <div className="manifesto-mark">✳</div>
        <div><span className="eyebrow">A LITTLE SPACE CHANGES A LOT</span><h2>Big plans need<br /><em>room to take root.</em></h2></div>
        <p>We bring landowners and people with plans together. No complicated detours—just a clearer path from “what if?” to “let's do this.”</p>
        <Link className="text-link" to="/register">Make your next move <span>↗</span></Link>
      </section>
      <Footer />
    </>
  );
}

function ListingDetail() {
  const { id: listingId } = useParams();
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/listings/${listingId}`).then((data) => setListing(data.listing)).catch((requestError) => setError(requestError.message));
  }, [listingId]);

  async function sendInquiry(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await api('/inquiries', { method: 'POST', body: JSON.stringify({ listing_id: listing.id, message }) });
      setNotice(result.message);
      setMessage('');
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!listing && !error) return <main className="page-shell"><div className="loading-panel" /></main>;
  if (!listing) return <main className="page-shell"><div className="notice notice-error">{error}</div><Link to="/">Back to explore</Link></main>;
  return (
    <main className="detail-page page-shell">
      <Link to="/#listings" className="back-link">← Back to the land library</Link>
      <div className="detail-layout">
        <div className="detail-main">
          <img className="detail-image" src={listing.image_url || fallbackImage} alt={listing.title} />
          <div className="detail-title-row"><div><span className="eyebrow">{listing.land_use.toUpperCase()} · {listing.area_acres} ACRES</span><h1>{listing.title}</h1><p className="listing-location">⌖ {listing.location}</p></div><span className="availability">Available now</span></div>
          <div className="detail-description"><h2>Room for your plans.</h2><p>{listing.description}</p></div>
          <div className="detail-description"><h2>What this land is good for.</h2><p>{listing.benefits || listing.description}</p></div>
          <div className="detail-facts"><div><small>LAND AREA</small><strong>{listing.area_acres} acres</strong></div><div><small>LEASE TYPE</small><strong>Flexible monthly</strong></div><div><small>LAND USE</small><strong>{listing.land_use}</strong></div></div>
        </div>
        <aside className="inquiry-card">
          <span className="eyebrow">YOUR NEXT STEP</span><div className="detail-price">{money(listing.monthly_price)}<small> / month</small></div><p>Have a question or a plan for this place? Send a note to get the conversation started.</p>
          {notice && <div className="notice notice-success">{notice}</div>}
          {error && <div className="notice notice-error">{error}</div>}
          {user?.role === 'user' ? (
            <>
            <div className="owner-contact"><span>LAND OWNER</span><strong>{listing.owner_name || 'Owner details available on request'}</strong></div>
            {listing.owner_email && <a className="button button-outline button-full" href={`mailto:${listing.owner_email}?subject=${encodeURIComponent(`Land-Rental enquiry: ${listing.title}`)}`}>Email the land owner ↗</a>}
            <ChatStarter listingId={listing.id} />
            <form onSubmit={sendInquiry} className="form-stack">
              <label className="form-label">A note for the owner<textarea required minLength="10" maxLength="1000" rows="5" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Tell them what you have in mind…" /></label>
              <button className="button button-green button-full" disabled={busy}>{busy ? 'Sending…' : 'Send an inquiry'} <span>↗</span></button>
            </form>
            </>
          ) : <Link className="button button-green button-full" to="/login">Sign in to contact the owner <span>↗</span></Link>}
          <small className="form-footnote">No commitment. Just a conversation.</small>
        </aside>
      </div>
    </main>
  );
}

function ChatStarter({ listingId }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function startChat() {
    setBusy(true);
    try {
      const { conversation_id: conversationId } = await api(`/chat/listings/${listingId}`, { method: 'POST' });
      navigate(`/dashboard?chat=${conversationId}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="button button-green button-full" onClick={startChat} disabled={busy}>
        {busy ? 'Opening chat…' : 'Chat with the land owner'} <span>↗</span>
      </button>
      {error && <div className="notice notice-error">{error}</div>}
    </>
  );
}

function ChatPanel({ admin = false, initialConversation = '' }) {
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(initialConversation);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadConversations() {
    try {
      const data = await api('/chat');
      setConversations(data.conversations);
      if (!selectedId && data.conversations.length) setSelectedId(String(data.conversations[0].id));
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function loadMessages(conversationId) {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    try {
      const data = await api(`/chat/${conversationId}/messages`);
      setMessages(data.messages);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => { loadConversations(); }, []);
  useEffect(() => {
    if (!selectedId) return undefined;
    loadMessages(selectedId);
    const timer = window.setInterval(() => loadMessages(selectedId), 4000);
    return () => window.clearInterval(timer);
  }, [selectedId]);

  async function sendMessage(event) {
    event.preventDefault();
    if (!draft.trim() || !selectedId) return;
    setBusy(true);
    try {
      await api(`/chat/${selectedId}/messages`, { method: 'POST', body: JSON.stringify({ body: draft }) });
      setDraft('');
      await Promise.all([loadMessages(selectedId), loadConversations()]);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const selected = conversations.find((item) => String(item.id) === String(selectedId));
  return (
    <div className="chat-panel">
      <aside className="chat-threads">
        {conversations.map((conversation) => (
          <button className={`chat-thread ${String(conversation.id) === String(selectedId) ? 'active' : ''}`} key={conversation.id} onClick={() => setSelectedId(String(conversation.id))}>
            <strong>{conversation.listing_title}</strong>
            <span>{admin ? conversation.renter_name : conversation.owner_name}</span>
            <small>{conversation.last_message || 'Start the conversation'}</small>
          </button>
        ))}
        {!conversations.length && <p className="chat-empty">{admin ? 'No renter messages yet.' : 'Open a land listing to message the owner through Land-Rental.'}</p>}
      </aside>
      <section className="chat-conversation">
        {selected ? <>
          <div className="chat-conversation-heading"><strong>{selected.listing_title}</strong><span>{admin ? <>{selected.renter_name} · <Link to={`/members/${selected.renter_id}`}>Shared profile</Link></> : `Owner contact: ${selected.owner_name}`}</span></div>
          <div className="chat-messages">
            {messages.map((message) => <div key={message.id} className={`chat-bubble ${message.is_mine ? 'mine' : ''}`}><small>{message.is_mine ? 'You' : message.sender_name}</small><p>{message.body}</p><time>{new Date(`${message.created_at.replace(' ', 'T')}Z`).toLocaleString()}</time></div>)}
            {!messages.length && <div className="chat-empty">No messages yet. Say hello to get started.</div>}
          </div>
          <form className="chat-compose" onSubmit={sendMessage}><input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength="2000" placeholder="Write a message…" aria-label="Message" /><button className="button button-green" disabled={busy || !draft.trim()}>{busy ? 'Sending…' : 'Send'} ↗</button></form>
        </> : <div className="chat-empty chat-prompt">{admin ? 'Choose a renter message to coordinate the land-owner response.' : 'Choose a conversation to continue chatting.'}</div>}
        {error && <div className="notice notice-error">{error}</div>}
      </section>
    </div>
  );
}

function ProfilePage() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/profile').then(({ profile: saved }) => {
      setProfile(saved);
      setForm(saved);
    }).catch((requestError) => setError(requestError.message));
  }, []);

  function updateField(event) {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setSuccess('');
    try {
      const result = await api('/profile', { method: 'PUT', body: JSON.stringify(form) });
      setProfile(result.profile);
      setForm(result.profile);
      updateUser({ name: result.profile.name });
      setSuccess('Your profile and privacy preferences are saved.');
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!form) return <main className="page-shell">{error ? <div className="notice notice-error">{error}</div> : <div className="loading-panel" />}</main>;
  return (
    <main className="profile-page page-shell">
      <Link to="/dashboard" className="back-link">← Back to my space</Link>
      <div className="profile-heading"><span className="eyebrow">YOUR ACCOUNT · PRIVATE BY DEFAULT</span><h1>Your profile.</h1><p>Your email is never shown on your public profile. Choose exactly which other details you'd like to share.</p></div>
      {error && <div className="notice notice-error">{error}</div>}
      {success && <div className="notice notice-success">{success}</div>}
      <form className="profile-form" onSubmit={saveProfile}>
        <div className="profile-fields">
          <label className="form-label">Name<input name="name" required minLength="2" maxLength="80" value={form.name} onChange={updateField} /></label>
          <label className="form-label">Account email<input value={form.email} readOnly /></label>
          <label className="form-label">Phone (optional)<input name="phone" maxLength="30" value={form.phone} onChange={updateField} placeholder="Your phone number" /></label>
          <label className="form-label">City (optional)<input name="city" maxLength="100" value={form.city} onChange={updateField} placeholder="Your city" /></label>
          <label className="form-label profile-bio">About you (optional)<textarea name="bio" maxLength="500" rows="4" value={form.bio} onChange={updateField} placeholder="Share a little about your land plans…" /></label>
        </div>
        <section className="privacy-options"><span className="eyebrow">YOU'RE IN CONTROL</span><h2>What can other signed-in members see?</h2>
          {[['share_name', 'Your name'], ['share_phone', 'Your phone'], ['share_city', 'Your city'], ['share_bio', 'Your short bio']].map(([key, label]) => <label className="privacy-row" key={key}><span><strong>{label}</strong><small>{form[key] ? 'Visible on your shared profile' : 'Private'}</small></span><input type="checkbox" name={key} checked={Boolean(form[key])} onChange={updateField} /></label>)}
          <p>These choices only control your shared profile. Your email and saved lands remain private.</p>
        </section>
        <div className="profile-actions"><button className="button button-green" disabled={busy}>{busy ? 'Saving…' : 'Save profile'} ↗</button></div>
      </form>
      {profile && <section className="public-profile-preview"><span className="eyebrow">PREVIEW · WHAT YOU CHOSE TO SHARE</span><h2>{profile.share_name ? profile.name : 'Private renter'}</h2><p>{profile.share_city ? profile.city : ''}</p>{profile.share_phone && <p>{profile.phone}</p>}{profile.share_bio && <p>{profile.bio}</p>}{!profile.share_name && !profile.share_phone && !profile.share_city && !profile.share_bio && <p>Nothing is shared. Your profile is private.</p>}</section>}
    </main>
  );
}

function SharedProfilePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/profiles/${id}`).then(({ profile: shared }) => setProfile(shared)).catch((requestError) => setError(requestError.message));
  }, [id]);

  if (!profile && !error) return <main className="page-shell"><div className="loading-panel" /></main>;
  const returnPath = user?.role === 'admin' ? '/admin' : '/dashboard';
  if (error) return <main className="page-shell"><div className="notice notice-error">{error}</div><Link to={returnPath}>Back</Link></main>;
  const hasSharedDetails = profile.name || profile.phone || profile.city || profile.bio;
  return (
    <main className="shared-profile-page page-shell">
      <Link to={returnPath} className="back-link">← Back to conversations</Link>
      <section className="public-profile-preview">
        <span className="eyebrow">RENTER PROFILE · SHARED DETAILS ONLY</span>
        <h1>{profile.name || 'Private renter'}</h1>
        {profile.city && <p><strong>City:</strong> {profile.city}</p>}
        {profile.phone && <p><strong>Phone:</strong> {profile.phone}</p>}
        {profile.bio && <p>{profile.bio}</p>}
        {!hasSharedDetails && <p>This renter has chosen to keep their profile private.</p>}
        <small>Email address and other private details are not shown.</small>
      </section>
    </main>
  );
}

function AuthPage({ admin = false, mode = 'login' }) {
  const { signIn, register, user } = useAuth();
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState(admin ? 'admin' : 'user');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const signedInUser = mode === 'register'
        ? await register(form)
        : await signIn({ email: form.email, password: form.password, role: selectedRole });
      navigate(signedInUser.role === 'admin' ? '/admin' : '/dashboard');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-art"><img src="https://images.unsplash.com/photo-1472396961693-142e6e269027?auto=format&fit=crop&w=1100&q=85" alt="" /><div className="auth-art-copy"><span className="eyebrow">A PLACE TO BEGIN</span><h2>Every good thing<br />starts with <em>ground.</em></h2></div></div>
      <section className="auth-content">
        <Link to="/" className="brand auth-brand"><span className="brand-mark">L</span>Land-Rental<span className="brand-dot">.</span></Link>
        <div className="auth-form-wrap">
          <span className="eyebrow">{mode === 'register' ? 'JOIN THE COMMUNITY' : selectedRole === 'admin' ? 'LAND-RENTAL · ADMIN' : 'WELCOME BACK'}</span>
          <h1>{mode === 'register' ? 'Make room for more.' : selectedRole === 'admin' ? 'Admin sign in.' : 'Good to see you.'}</h1>
          <p>{mode === 'register' ? 'Create a renter account and start exploring.' : selectedRole === 'admin' ? 'Sign in with your administrator account.' : 'Sign in to pick up where you left off.'}</p>
          {error && <div className="notice notice-error">{error}</div>}
          <form onSubmit={submit} className="form-stack">
            {mode === 'register' && <label className="form-label">Your name<input required minLength="2" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Aanya Sharma" autoComplete="name" /></label>}
            {mode === 'login' && <div className="role-selector" role="radiogroup" aria-label="Select account type">
              <button type="button" role="radio" aria-checked={selectedRole === 'user'} className={selectedRole === 'user' ? 'selected' : ''} onClick={() => setSelectedRole('user')}>Renter / User</button>
              <button type="button" role="radio" aria-checked={selectedRole === 'admin'} className={selectedRole === 'admin' ? 'selected' : ''} onClick={() => setSelectedRole('admin')}>Admin</button>
            </div>}
            <label className="form-label">Email address<input required type="email" pattern={mode === 'register' || selectedRole === 'user' ? '[^\\s@]+@gmail\\.com' : undefined} title={mode === 'register' || selectedRole === 'user' ? 'Use a Gmail address ending in @gmail.com' : undefined} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder={mode === 'login' && selectedRole === 'admin' ? 'admin.land.rental.demo@gmail.com' : 'you@gmail.com'} autoComplete="email" /></label>
            <label className="form-label">Password<input required type="password" minLength={mode === 'register' ? 8 : undefined} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></label>
            <button className="button button-green button-full auth-submit" disabled={busy}>{busy ? 'One moment…' : mode === 'register' ? 'Create my account' : 'Sign in'} <span>↗</span></button>
          </form>
          {!admin && <p className="auth-switch">{mode === 'register' ? 'Already have an account?' : 'New to Land-Rental?'} <Link to={mode === 'register' ? '/login' : '/register'}>{mode === 'register' ? 'Log in' : 'Create an account'}</Link></p>}
          {admin && <p className="auth-switch"><Link to="/login">← Back to renter sign in</Link></p>}
        </div>
        <span className="auth-legal">By continuing, you agree to use Land-Rental responsibly.</span>
      </section>
    </main>
  );
}

function UserDashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState({ favorites: [], inquiries: [] });
  const [error, setError] = useState('');

  useEffect(() => {
    api('/dashboard').then(setData).catch((requestError) => setError(requestError.message));
  }, []);

  function removeFavorite(listingId) {
    setData((current) => ({ ...current, favorites: current.favorites.filter((item) => item.id !== listingId) }));
  }

  return (
    <main className="dashboard-page page-shell">
      <div className="dashboard-heading"><div><span className="eyebrow">YOUR LR RENTAL SPACE</span><h1>Welcome back, {user?.name.split(' ')[0]}.</h1><p>Your saved places and conversations, all in one spot.</p></div><Link className="button button-green" to="/#listings">Explore land <span>↗</span></Link></div>
      {error && <div className="notice notice-error">{error}</div>}
      <section className="dashboard-section"><div className="dashboard-section-title"><div><span className="eyebrow">THE SHORTLIST</span><h2>Places you've saved</h2></div><span className="count-pill">{data.favorites.length}</span></div>
        {data.favorites.length ? <div className="listing-grid">{data.favorites.map((listing) => <ListingCard key={listing.id} listing={listing} saved onFavorite={removeFavorite} />)}</div> : <div className="empty-dashboard"><span>♡</span><div><h3>Your shortlist starts here.</h3><p>Save a place that feels right, then come back when you're ready.</p></div><Link to="/#listings" className="text-link">Explore available land ↗</Link></div>}
      </section>
      <section className="dashboard-section"><div className="dashboard-section-title"><div><span className="eyebrow">THE CONVERSATION</span><h2>Your inquiries</h2></div><span className="count-pill">{data.inquiries.length}</span></div>
        {data.inquiries.length ? <div className="inquiry-list">{data.inquiries.map((item) => <article className="inquiry-row" key={item.id}><div><strong>{item.listing_title}</strong><span>{item.listing_location}</span><p>{item.message}</p></div><span className={`status-pill status-${item.status}`}>{item.status}</span></article>)}</div> : <div className="empty-dashboard"><span>↗</span><div><h3>No conversations yet.</h3><p>Have a question about a listing? Send an inquiry to get started.</p></div></div>}
      </section>
      <section className="dashboard-section"><div className="dashboard-section-title"><div><span className="eyebrow">DIRECT MESSAGES</span><h2>Chat with land owners</h2></div></div><ChatPanel initialConversation={searchParams.get('chat') || ''} /></section>
    </main>
  );
}

const emptyListing = { title: '', location: '', area_acres: '', monthly_price: '', land_use: 'Agriculture', description: '', benefits: '', image_url: '', owner_name: '', owner_email: '', status: 'available' };

function AdminPage() {
  const [overview, setOverview] = useState({ stats: {}, listings: [], inquiries: [] });
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyListing);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      setOverview(await api('/admin/overview'));
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => { refresh(); }, []);

  function startCreate() {
    setEditing('new');
    setForm(emptyListing);
  }

  function startEdit(listing) {
    setEditing(listing.id);
    setForm({ ...listing });
  }

  async function saveListing(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api(editing === 'new' ? '/listings' : `/listings/${editing}`, {
        method: editing === 'new' ? 'POST' : 'PUT',
        body: JSON.stringify(form),
      });
      setEditing(null);
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteListing(id) {
    if (!window.confirm('Delete this listing? Its saved references and inquiries will also be removed.')) return;
    try {
      await api(`/listings/${id}`, { method: 'DELETE' });
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function updateInquiry(id, status) {
    try {
      await api(`/inquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const { user } = useAuth();
  return (
    <main className="admin-page page-shell">
      <div className="admin-heading"><div><span className="eyebrow">LAND-RENTAL · CONTROL ROOM</span><h1>Good morning, {user?.name.split(' ')[0]}.</h1><p>A clear view of the places and people on Land-Rental.</p></div><button className="button button-dark" onClick={startCreate}>＋ Add a listing</button></div>
      {error && <div className="notice notice-error">{error}</div>}
      <div className="stats-grid">
        <div className="stat-card"><span>ALL LISTINGS</span><strong>{overview.stats.listings ?? '—'}</strong><small>Places on Land-Rental</small></div>
        <div className="stat-card stat-highlight"><span>AVAILABLE</span><strong>{overview.stats.available ?? '—'}</strong><small>Ready for a new plan</small></div>
        <div className="stat-card"><span>RENTER ACCOUNTS</span><strong>{overview.stats.renters ?? '—'}</strong><small>Community members</small></div>
        <div className="stat-card"><span>INQUIRIES</span><strong>{overview.stats.inquiries ?? '—'}</strong><small>Conversations started</small></div>
      </div>
      <section className="admin-section"><div className="dashboard-section-title"><div><span className="eyebrow">THE LAND LIBRARY</span><h2>Manage listings</h2></div><span className="count-pill">{overview.listings.length} total</span></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>LAND</th><th>OWNER</th><th>AREA</th><th>MONTHLY RENT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
          {overview.listings.map((listing) => <tr key={listing.id}><td><div className="table-land"><img src={listing.image_url || fallbackImage} alt="" /><span><strong>{listing.title}</strong><small>{listing.location}</small></span></div></td><td>{listing.owner_name || 'Owner not set'}<small className="table-owner-email">{listing.owner_email}</small></td><td>{listing.area_acres} ac</td><td>{money(listing.monthly_price)}</td><td><span className={`status-pill status-${listing.status}`}>{listing.status}</span></td><td><div className="table-actions"><button onClick={() => startEdit(listing)}>Edit</button><button className="delete-action" onClick={() => deleteListing(listing.id)}>Delete</button></div></td></tr>)}
          {!overview.listings.length && <tr><td colSpan="6" className="table-empty">No listings yet. Add the first place to the library.</td></tr>}
        </tbody></table></div>
      </section>
      <section className="admin-section"><div className="dashboard-section-title"><div><span className="eyebrow">INBOX</span><h2>Latest inquiries</h2></div></div>
        <div className="inquiry-list">{overview.inquiries.length ? overview.inquiries.map((item) => <article className="admin-inquiry-row" key={item.id}><div><strong>{item.listing_title}</strong><span>{item.renter_name}</span><p>{item.message}</p></div><select aria-label={`Update status for inquiry ${item.id}`} value={item.status} onChange={(event) => updateInquiry(item.id, event.target.value)}><option value="new">New</option><option value="reviewed">Reviewed</option><option value="closed">Closed</option></select></article>) : <div className="table-empty">No inquiries received yet.</div>}</div>
      </section>
      <section className="admin-section"><div className="dashboard-section-title"><div><span className="eyebrow">OWNER MESSAGES</span><h2>Renter contact inbox</h2></div></div><ChatPanel admin /></section>
      {editing !== null && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null); }}><section className="listing-modal"><div className="modal-heading"><div><span className="eyebrow">{editing === 'new' ? 'GROW THE LIBRARY' : 'UPDATE THE DETAILS'}</span><h2>{editing === 'new' ? 'Add a place.' : 'Edit listing.'}</h2></div><button className="icon-button" onClick={() => setEditing(null)} aria-label="Close">×</button></div>
        <form className="form-stack" onSubmit={saveListing}>
          <div className="form-grid"><label className="form-label">Listing title<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className="form-label">Location<input required value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="City, State" /></label><label className="form-label">Area (acres)<input required type="number" min="0.1" step="0.1" value={form.area_acres} onChange={(event) => setForm({ ...form, area_acres: event.target.value })} /></label><label className="form-label">Monthly rent (INR)<input required type="number" min="0" value={form.monthly_price} onChange={(event) => setForm({ ...form, monthly_price: event.target.value })} /></label><label className="form-label">Land use<select value={form.land_use} onChange={(event) => setForm({ ...form, land_use: event.target.value })}><option>Agriculture</option><option>Orchard</option><option>Commercial</option><option>Recreation</option></select></label><label className="form-label">Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="available">Available</option><option value="leased">Leased</option></select></label></div>
          <div className="form-grid"><label className="form-label">Land owner's name<input required value={form.owner_name} onChange={(event) => setForm({ ...form, owner_name: event.target.value })} /></label><label className="form-label">Owner Gmail<input required type="email" pattern={'[^\\s@]+@gmail\\.com'} title="Owner email must end in @gmail.com" value={form.owner_email} onChange={(event) => setForm({ ...form, owner_email: event.target.value })} placeholder="owner@gmail.com" /></label></div>
          <label className="form-label">Why is this land beneficial?<textarea required minLength="10" rows="3" value={form.benefits} onChange={(event) => setForm({ ...form, benefits: event.target.value })} placeholder="Describe water access, soil, roads, permitted uses, or other benefits…" /></label>
          <label className="form-label">Full land description<textarea required minLength="10" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <label className="form-label">Land photo<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 2 * 1024 * 1024) {
              setError('Please choose an image smaller than 2 MB.');
              event.target.value = '';
              return;
            }
            const reader = new FileReader();
            reader.onload = () => setForm((current) => ({ ...current, image_url: String(reader.result) }));
            reader.onerror = () => setError('Could not read the selected image.');
            reader.readAsDataURL(file);
          }} /></label>
          {form.image_url && <img className="listing-image-preview" src={form.image_url} alt="Selected land preview" />}
          <label className="form-label">Or use an image URL<input type="url" value={form.image_url.startsWith('data:image/') ? '' : form.image_url} onChange={(event) => setForm({ ...form, image_url: event.target.value })} placeholder="https://…" /></label>
          <div className="modal-actions"><button className="button button-outline" type="button" onClick={() => setEditing(null)}>Cancel</button><button className="button button-green" disabled={busy}>{busy ? 'Saving…' : 'Save listing'} <span>↗</span></button></div>
        </form></section></div>}
    </main>
  );
}

function PracticalsPage() {
  const [monthly, setMonthly] = useState(18000);
  const [months, setMonths] = useState(12);
  const [checks, setChecks] = useState([false, false, false]);
  const [apiStatus, setApiStatus] = useState('');
  const [apiError, setApiError] = useState('');

  async function checkApi() {
    setApiStatus('Loading live listings…');
    setApiError('');
    try {
      const result = await api('/listings');
      setApiStatus(`API fetch successful — ${result.listings.length} available listings received.`);
    } catch (error) {
      setApiStatus('');
      setApiError(error.message);
    }
  }

  const labs = [
    ['01', 'Semantic page structure', 'Semantic HTML landmarks used throughout the marketplace, dashboard and practicals.'],
    ['02', 'CSS layout & responsive grid', 'Responsive listing grid, card layouts, mobile navigation and breakpoints.'],
    ['03', 'Git version control', 'Project structure is ready for Git; initialize with git init and track your milestones.'],
    ['04', 'Responsive navigation', 'The shared navigation adapts to narrow screens and keeps role-based destinations clear.'],
    ['05', 'JavaScript theme switching', 'Use the moon/sun control in the header to switch and save light/dark theme preference.'],
    ['06', 'ES6 lease calculator', 'Estimate your total lease cost for a selected monthly rent and lease duration.'],
    ['07', 'Form validation', 'Sign-up, listing forms and inquiries use required fields, type checks and length constraints.'],
    ['08', 'DOM checklist', 'An interactive checklist below keeps track of basic land-visit questions.'],
    ['09', 'API fetch integration', 'Fetch available listings from the Express API using the live check below.'],
  ];

  return (
    <main className="practicals-page page-shell">
      <div className="practicals-hero"><span className="eyebrow">FRONT-END WEB DEVELOPMENT · LAB RECORD</span><h1>Built to learn.<br /><em>Ready to grow.</em></h1><p>All nine lab practicals are represented in this working marketplace—from semantic HTML and responsive layouts to ES6 calculations and a live backend API.</p></div>
      <div className="lab-layout"><section className="lab-list"><div className="dashboard-section-title"><div><span className="eyebrow">THE COMPLETE SET</span><h2>Nine practicals, one project.</h2></div></div>
        {labs.map(([number, title, description]) => <article className="lab-row" key={number}><span className="lab-number">{number}</span><div><h3>{title}</h3><p>{description}</p></div><span className="lab-check">✓</span></article>)}
      </section>
      <aside className="lab-widgets">
        <section className="widget-card"><span className="eyebrow">PRACTICAL 06 · ES6</span><h2>Lease calculator</h2><p>Plan the total rent for your lease period.</p><label className="form-label">Monthly rent<input type="number" min="0" value={monthly} onChange={(event) => setMonthly(Number(event.target.value))} /></label><label className="form-label">Lease duration (months)<input type="number" min="1" max="120" value={months} onChange={(event) => setMonths(Number(event.target.value))} /></label><div className="calculator-total"><span>Estimated total</span><strong>{money(monthly * months)}</strong></div></section>
        <section className="widget-card checklist-card"><span className="eyebrow">PRACTICAL 08 · CHECKLIST</span><h2>Before a site visit</h2>{['Check the access road', 'Ask about water availability', 'Confirm permitted land use'].map((item, index) => <label className="check-row" key={item}><input type="checkbox" checked={checks[index]} onChange={() => setChecks(checks.map((checked, i) => i === index ? !checked : checked))} /><span>{item}</span></label>)}<small>{checks.filter(Boolean).length} of 3 checked</small></section>
        <section className="widget-card api-widget"><span className="eyebrow">PRACTICAL 09 · API</span><h2>Live data, not a mock.</h2><p>Connect to the backend and fetch current listings.</p><button className="button button-green button-full" onClick={checkApi}>Fetch available land <span>↗</span></button>{apiStatus && <div className="notice notice-success">{apiStatus}</div>}{apiError && <div className="notice notice-error">{apiError}</div>}</section>
      </aside></div>
      <Footer />
    </main>
  );
}

function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <main className="page-shell"><div className="loading-panel" /></main>;
  if (!user) return <Navigate to={role === 'admin' ? '/admin/login' : '/login'} state={{ from: location }} replace />;
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  return children;
}

function SignedInRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <main className="page-shell"><div className="loading-panel" /></main>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  const [theme] = useState(localStorage.getItem('lrental_theme') || 'light');
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  return (
    <div className="app-shell">
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/listings/:id" element={<ListingDetail />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/admin/login" element={<AuthPage admin />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/dashboard" element={<ProtectedRoute role="user"><UserDashboard /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute role="user"><ProfilePage /></ProtectedRoute>} />
        <Route path="/members/:id" element={<SignedInRoute><SharedProfilePage /></SignedInRoute>} />
        <Route path="/admin" element={<ProtectedRoute role="admin"><AdminPage /></ProtectedRoute>} />
        <Route path="/practicals" element={<PracticalsPage />} />
        <Route path="*" element={<main className="page-shell not-found"><span className="eyebrow">404 · THIS PLACE ISN'T ON THE MAP</span><h1>Well, that's a plot twist.</h1><Link className="button button-green" to="/">Return to Land-Rental</Link></main>} />
      </Routes>
    </div>
  );
}
