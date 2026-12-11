#!/usr/bin/env python3
"""BROTHERS TC: 17시경 월말 실시간 출석을 '조회 전용' Firestore 문서로 1회 확정.

Firestore hallOfFame/YYYY-MM is created only once; subsequent job executions do not update it.
Firebase service-account credential JSON must be supplied as an encrypted Actions secret.
"""
from __future__ import annotations

from calendar import monthrange
from datetime import datetime
from zoneinfo import ZoneInfo
import json
import os
import re

KST = ZoneInfo("Asia/Seoul")


def valid_day(date: str, ym: str) -> bool:
    if not isinstance(date, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        return False
    if not date.startswith(ym):
        return False
    try:
        weekday = datetime.strptime(date, "%Y-%m-%d").weekday()
    except ValueError:
        return False
    return weekday < 5


def count_weekdays(ym: str) -> int:
    y, m = map(int, ym.split("-"))
    return sum(datetime(y, m, day).weekday() < 5 for day in range(1, monthrange(y,m)[1] + 1))


def build_snapshot(ym: str, members: list[dict], events: list[dict], records: list[dict], finalized_at: str) -> dict:
    """Keep at most one reply per person+date; day_YYYY-MM-DD takes priority over old events."""
    active = {str(m['id']): str(m.get('name', '')) for m in members if m.get('active', True) is not False}
    old_events = {str(e['id']): str(e['date']) for e in events if e.get('id') and e.get('date')}
    daily = {}
    for entry in records:
        member_id = str(entry.get('memberId', ''))
        if member_id not in active:
            continue
        eid = str(entry.get('eventId', ''))
        new_id = re.fullmatch(r'day_(\d{4}-\d{2}-\d{2})',eid)
        date = new_id.group(1) if new_id else old_events.get(eid)
        if not valid_day(date, ym):
            continue
        key = (date, member_id)
        prev = daily.get(key)
        if prev is None or (new_id and not prev['is_day']):
            daily[key] = {'status':entry.get('status'), 'is_day':bool(new_id)}

    count = {mid: 0 for mid in active}
    for (_, member_id), r in daily.items():
        if r['status'] == 'yes':
            count[member_id] += 1

    rankings = [dict(memberId=mid,name=name,attendanceDays=count[mid]) for mid,name in active.items()]
    rankings.sort(key=lambda r:(-r['attendanceDays'],r['name']))
    old_count, rank = None, 0
    for i, r in enumerate(rankings):
        if r['attendanceDays'] != old_count:
            rank = i + 1
        r['rank'] = rank
        old_count = r['attendanceDays']
    first = rankings[0]['attendanceDays'] if rankings else 0
    winners = [r['name'] for r in rankings if first>0 and r['attendanceDays']==first]
    return {'month':ym, 'meetingDays':count_weekdays(ym), 'ranking':rankings,
            'winners':winners, 'winnerDays':first, 'cutoffKst':'17:00',
            'finalizedAt':finalized_at,'source':'Firebase attendance: yes (one per weekday)',
            'final':True}


def is_last_day_after_5(now: datetime) -> bool:
    return now.day == monthrange(now.year, now.month)[1] and now.hour >= 17


def main() -> None:
    now = datetime.now(KST)
    if not is_last_day_after_5(now):
        print(f'Not the last day after 17:00 KST ({now.isoformat()}); skipping.')
        return
    secret = os.environ.get('FIREBASE_SERVICE_ACCOUNT_JSON')
    if not secret:
        raise SystemExit('Missing encrypted GitHub Actions secret: FIREBASE_SERVICE_ACCOUNT_JSON')
    import firebase_admin
    from firebase_admin import credentials, firestore
    from google.api_core.exceptions import AlreadyExists

    cred_data = json.loads(secret)
    app = firebase_admin.initialize_app(credentials.Certificate(cred_data))
    db = firestore.client(app)
    ym = now.strftime('%Y-%m')
    target = db.collection('hallOfFame').document(ym)
    if target.get().exists:
        print(f'Archive {ym} already exists. No changes made.')
        return
    members = [{**(doc.to_dict() or {}), 'id':doc.id} for doc in db.collection('members').stream()]
    events = [{**(doc.to_dict() or {}), 'id':doc.id} for doc in db.collection('events').stream()]
    attendance = [{**(doc.to_dict() or {}), 'id':doc.id} for doc in db.collection('attendance').stream()]
    snapshot = build_snapshot(ym, members, events, attendance, now.strftime('%Y-%m-%d %H:%M KST'))
    try:
        target.create(snapshot)  # Atomic: create only, never overwrite a finalized month.
        print(f'Created frozen {ym} Hall of Fame: {len(snapshot["ranking"])} members, winners: {snapshot["winners"]}')
    except AlreadyExists:
        print(f'Archive {ym} created by another run. Kept original.')


if __name__ == '__main__':
    main()
