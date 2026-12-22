"""Exercise production schema with separate SQLite connections and concurrent writers."""
import sqlite3, tempfile, pathlib, concurrent.futures, uuid
root=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    path=d+'/ledger.db'
    def connection():
        c=sqlite3.connect(path,timeout=15,isolation_level=None)
        c.execute('PRAGMA foreign_keys=ON')
        return c
    c=connection()
    for f in sorted((root/'migrations').glob('*.sql')): c.executescript(f.read_text())
    c.execute('PRAGMA journal_mode=WAL')
    for u in ('a','b','c'): c.execute('INSERT INTO gp_wallet_users(id,salt,verifier,created) VALUES(?,?,?,0)',(u,'salt','verifier'))
    c.execute("INSERT INTO gp_wallet_channel_entries(id,provider,destination,enabled,changed,account_type) VALUES('test-bkash','bkash','01700000001',1,0,'personal')")
    def order(conn,uid,kind,provider,destination,amount,trx='',nonce=None):
        oid=str(uuid.uuid4())
        conn.execute('INSERT INTO gp_wallet_orders(id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,destination_type) VALUES(?,?,?,0,?,?,?,?,?,?,?,?) ON CONFLICT(uid,nonce) DO NOTHING',(oid,uid,nonce or oid,kind,provider,destination,'01700000002' if kind=='deposit' else '',trx,'prepaid' if kind=='recharge' else '',amount,'personal' if kind=='deposit' else ''))
        return oid
    def action(conn,id,what,reference='TESTREF'):
        conn.execute("INSERT INTO gp_wallet_actions(order_id,action,reference,actor,created) VALUES(?,?,?,'owner',0)",(id,what,reference))
    def bal(acct):
        return c.execute('SELECT coalesce((SELECT balance FROM gp_wallet_balances WHERE account=?),0)',(acct,)).fetchone()[0]
    def denied(fn):
        try: fn()
        except sqlite3.IntegrityError: return
        raise AssertionError('expected rejection')
    # A Nagad virtual number can be saved without altering existing MFS channel rules.
    c.execute("INSERT INTO gp_wallet_channel_entries(id,provider,destination,enabled,changed,account_type) VALUES('test-nagad','nagad','9856000000000000',1,0,'personal')")
    assert c.execute("SELECT destination FROM gp_wallet_channel_entries WHERE provider='nagad'").fetchone()[0]=='9856000000000000'
    denied(lambda:c.execute("UPDATE gp_wallet_channel_entries SET destination='985600000000000' WHERE provider='nagad'"))
    denied(lambda:c.execute("UPDATE gp_wallet_channel_entries SET destination='98560000000000000' WHERE provider='nagad'"))
    denied(lambda:c.execute("UPDATE gp_wallet_channel_entries SET destination='98560000A0000000' WHERE provider='nagad'"))
    denied(lambda:c.execute("UPDATE gp_wallet_channel_entries SET destination='9856000000000000' WHERE provider='bkash'"))
    c.execute("INSERT INTO gp_wallet_channel_entries(id,provider,destination,enabled,changed,account_type) VALUES('nagad-second','nagad','01700000014',1,0,'agent')")
    assert c.execute("SELECT count(*) FROM gp_wallet_channel_entries WHERE provider='nagad' AND enabled=1").fetchone()[0]==2
    c.execute("UPDATE gp_wallet_channel_entries SET enabled=0 WHERE id='nagad-second'")
    denied(lambda:order(c,'a','deposit','nagad','01700000014',1000,'DISABLED'))
    c.execute("UPDATE gp_wallet_channel_entries SET enabled=1 WHERE id='nagad-second'")
    dep=order(c,'a','deposit','bkash','01700000001',10000,'TX0001')
    assert bal('user:a')==0
    denied(lambda:order(c,'b','deposit','bkash','01700000001',10000,'TX0001'))
    def approve(_):
        with connection() as x:
            try: action(x,dep,'approve','TX0001');return True
            except sqlite3.IntegrityError:return False
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: assert sum(pool.map(approve,range(8)))==1
    assert bal('user:a')==10000
    def transfer(i):
        with connection() as x:
            try: order(x,'a','internal','globalpay','b',3000);return True
            except sqlite3.IntegrityError:return False
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool: assert sum(pool.map(transfer,range(12)))==3
    assert bal('user:a')==1000 and bal('user:b')==9000
    nonce=str(uuid.uuid4())
    order(c,'b','internal','globalpay','a',1000,nonce=nonce)
    order(c,'b','internal','globalpay','a',1000,nonce=nonce)
    assert bal('user:a')==2000 and bal('user:b')==8000
    denied(lambda:order(c,'a','internal','globalpay','missing',100))
    ext=order(c,'a','external','nagad','01700000003',1500)
    assert bal('user:a')==500 and bal('reserve:'+ext)==1500
    denied(lambda:action(c,ext,'settle'))
    def claim(_):
        with connection() as x:
            try:action(x,ext,'claim');return True
            except sqlite3.IntegrityError:return False
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: assert sum(pool.map(claim,range(8)))==1
    action(c,ext,'settle','PROVIDER1')
    denied(lambda:action(c,ext,'refund'))
    assert bal('reserve:'+ext)==0
    rec=order(c,'b','recharge','gp','01700000004',2000)
    assert bal('user:b')==6000
    action(c,rec,'claim')
    denied(lambda:action(c,rec,'settle','PROVIDER1'))
    action(c,rec,'refund','NOT PAID')
    assert bal('user:b')==8000 and bal('reserve:'+rec)==0
    denied(lambda:action(c,rec,'refund'))
    denied(lambda:c.execute('DELETE FROM gp_wallet_journal'))
    denied(lambda:c.execute("UPDATE gp_wallet_orders SET amount=1"))
    assert c.execute('SELECT sum(balance) FROM gp_wallet_balances').fetchone()[0]==0
    assert c.execute("SELECT count(*) FROM gp_wallet_balances WHERE account NOT LIKE 'clearing:%' AND balance<0").fetchone()[0]==0
    # Admin-approved gifts are spendable in the same ledger as wallet-to-wallet transfers.
    gift=str(uuid.uuid4())
    c.execute("INSERT INTO gp_manual_credits(id,uid,amount,note,created) VALUES(?, 'c', 150000, 'Admin gift', 0)",(gift,))
    assert bal('user:c')==0, 'Pending admin gift must not be spendable'
    c.execute("UPDATE gp_manual_credits SET status='approved',reviewed=1,reviewer='owner' WHERE id=? AND status='pending'",(gift,))
    assert bal('user:c')==150000, 'Approved admin gift must reach main wallet balance'
    gift_transfer=order(c,'c','internal','globalpay','b',50000)
    assert bal('user:c')==100000 and bal('user:b')==58000, 'Gift balance must be transferable'
    denied(lambda:order(c,'c','internal','globalpay','b',100001))
    assert bal('user:c')==100000, 'Insufficient-balance transfer must not debit sender'
    c.execute("UPDATE gp_manual_credits SET status='approved' WHERE id=?",(gift,))
    assert bal('user:c')==100000, 'Admin gift must not be posted twice'
    print('Admin gift -> main wallet -> internal transfer and overdraft protection passed')
    assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    print('Ledger concurrency, replay, reserve, refund, immutability and double-entry invariants passed')

# Upgrade an existing deployment without dropping banner content or guessing account type.
with sqlite3.connect(':memory:') as upgrade:
    for f in sorted((root/'migrations').glob('*.sql')):
        if f.name.startswith('0007'): break
        upgrade.executescript(f.read_text())
    upgrade.execute("INSERT INTO gp_wallet_channels VALUES('bkash','01700000001',1,1)")
    upgrade.execute("INSERT INTO gp_wallet_banners VALUES(5,'Old banner','old-image',1)")
    old_audit=upgrade.execute('SELECT count(*) FROM gp_wallet_audit').fetchone()[0]
    upgrade.executescript((root/'migrations'/'0007_wallet_qr_channels.sql').read_text())
    assert upgrade.execute('SELECT account_type FROM gp_wallet_channels').fetchone()[0]=='unclassified'
    assert upgrade.execute('SELECT title FROM gp_wallet_banners WHERE slot=5').fetchone()[0]=='Old banner'
    assert upgrade.execute('SELECT count(*) FROM gp_wallet_audit').fetchone()[0]==old_audit
    upgrade.execute("INSERT INTO gp_wallet_banners VALUES(10,'New banner','new-image',2)")
    assert upgrade.execute('SELECT count(*) FROM gp_wallet_banners').fetchone()[0]==2
print('Existing provider and banner migrations preserved; ten-slot limit passed')

# Legacy D1 deployments with 0024 but not 0025 can apply 0026 safely.
with sqlite3.connect(':memory:') as old:
    for file in sorted((root/'migrations').glob('*.sql')):
        if file.name.startswith('0025'): break
        old.executescript(file.read_text())
    old.execute("INSERT INTO gp_wallet_channels(provider,destination,enabled,changed,account_type) VALUES('nagad','01700000014',1,123,'personal')")
    old.execute("INSERT INTO gp_wallet_channels(provider,destination,enabled,changed,account_type) VALUES('bkash','01700000001',1,120,'unclassified')")
    old.executescript((root/'migrations'/'0026_multi_mfs_channels.sql').read_text())
    assert old.execute("SELECT destination,enabled FROM gp_wallet_channel_entries WHERE id='legacy-nagad'").fetchone()==('01700000014',1)
    assert old.execute("SELECT enabled,account_type FROM gp_wallet_channel_entries WHERE id='legacy-bkash'").fetchone()==(1,'unclassified'), 'Legacy unclassified channel must not make migration fail'
    old.execute("INSERT INTO gp_wallet_channel_entries(id,provider,destination,enabled,changed,account_type) VALUES('virtual','nagad','9856000000000000',1,125,'personal')")
    old.executescript((root/'migrations'/'0026_multi_mfs_channels.sql').read_text())
    assert old.execute("SELECT count(*) FROM gp_wallet_channel_entries WHERE provider='nagad'").fetchone()[0]==2
    assert old.execute("PRAGMA integrity_check").fetchone()[0]=='ok'
print('Multi-number migration preserves pre-0025 D1 data and is reentrant')

# Calculator lease is additive, independent of existing financial tables.
with sqlite3.connect(':memory:') as d:
    d.executescript((root/'migrations'/'0027_admin_calculator_lease.sql').read_text())
    d.execute("INSERT INTO gp_admin_calc_lease(session_hash,unlock_until) VALUES('admin-a',300000)")
    d.execute("INSERT INTO gp_admin_calc_lease(session_hash,unlock_until) VALUES('admin-b',400000)")
    d.execute("DELETE FROM gp_admin_calc_lease WHERE session_hash='admin-a'")
    assert d.execute("SELECT unlock_until FROM gp_admin_calc_lease WHERE session_hash='admin-b'").fetchone()[0]==400000
    assert d.execute("PRAGMA integrity_check").fetchone()[0]=='ok'
print('Per-session calculator lease schema is additive and independently revocable')
