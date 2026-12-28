# One photograph -> points in metres (MoGe-2 by Microsoft, MIT licence) -> stood upright on its floor -> plan from above, heights, sizes of things.
# Called by scripts/measure.mjs.  stdin: [{ "photo", "out", "boxes": [{ "name", "box": [x0, y0, x1, y1] in thousandths of the picture }] }]
import json, sys, time, os
import cv2, numpy as np, torch
from moge.model.v2 import MoGeModel
JOBS = json.load(sys.stdin)
DEV = 'cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu'
model = None
rng = np.random.default_rng(1)

def points(im, cache):
    global model
    if os.path.exists(cache):
        z = np.load(cache); return z['p'], z['m'], z['k']
    if model is None:
        model = MoGeModel.from_pretrained('microsoft/moge-2-vitl-normal').to(DEV).eval()
    x = torch.tensor(im[:, :, ::-1].copy() / 255, dtype=torch.float32, device=DEV).permute(2, 0, 1)
    with torch.inference_mode(): o = model.infer(x, use_fp16=DEV == 'cuda', resolution_level=9 if DEV != 'cpu' else 5)
    p = o['points'].float().cpu().numpy(); m = o['mask'].cpu().numpy().astype(bool) & np.isfinite(p).all(-1); k = o['intrinsics'].float().cpu().numpy()
    p = np.where(m[..., None], p, 0); np.savez_compressed(cache, p=p.astype(np.float32), m=m, k=k)
    return p, m, k

def plane(P, up, tol):
    best = None
    for _ in range(400):
        a, b, c = P[rng.integers(len(P), size=3)]; n = np.cross(b - a, c - a); l = np.linalg.norm(n)
        if l < 1e-6: continue
        n = n / l * np.sign(n @ up or 1)
        if n @ up < .85: continue
        k = (abs((P - a) @ n) < tol).sum()
        if best is None or k > best[0]: best = (k, n, a)
    if best is None: return None
    _, n, a = best; Q = P[abs((P - a) @ n) < tol]; c = Q.mean(0); n = np.linalg.svd(Q[:20000] - c, full_matrices=False)[2][2]
    return n * np.sign(n @ up), c

for job in JOBS:
    im = cv2.imread(job['photo']); h, w = im.shape[:2]; s = 1024 / max(h, w); im = cv2.resize(im, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA); h, w = im.shape[:2]
    t = time.time(); P, M, K = points(im, job['out'] + '.npz'); up = np.array([0, -1., 0]); res = {'photo': job['photo'], 'device': DEV, 'seconds': round(time.time() - t, 1)}
    a, b = np.roll(P, -3, 1) - np.roll(P, 3, 1), np.roll(P, -3, 0) - np.roll(P, 3, 0); N = np.cross(a, b); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9; N *= -np.sign((N * P).sum(-1, keepdims=True))
    ok = M.copy(); ok[:4] = ok[-4:] = False; ok[:, :4] = ok[:, -4:] = False
    F = P[ok & (N @ up > .8) & (np.arange(h)[:, None] > h * .45)]; pl = plane(F, up, .05) if len(F) > 600 else None
    if pl is None:
        res['error'] = 'no floor visible: take a photograph that shows the floor'; print(json.dumps(res)); continue
    n, c = pl; z = np.array([0, 0, 1.]) - n * n[2]; z /= np.linalg.norm(z); R = np.stack([np.cross(n, z), n, z])  # x right, y up, z ahead
    if (R @ np.array([1., 0, 0]))[0] < 0: R[0] *= -1
    Q, V, cam = (P - c) @ R.T, N @ R.T, -c @ R.T
    # turned so that most walls run along or across the picture
    wall = ok & (abs(V[..., 1]) < .25) & (Q[..., 1] > .3); res['turned'] = 0
    if wall.sum() > 500:
        ang = np.arctan2(V[wall][:, 0], V[wall][:, 2]) % (np.pi / 2); H = np.histogram(ang, 90, (0, np.pi / 2))[0]; H = np.convolve(np.r_[H[-3:], H, H[:3]], np.ones(5), 'same')[3:-3]
        y = (H.argmax() + .5) * np.pi / 180; y = y if y < np.pi / 4 else y - np.pi / 2; C, S = np.cos(y), np.sin(y); T = np.array([[C, 0, -S], [0, 1, 0], [S, 0, C]]); Q, V, cam = Q @ T.T, V @ T.T, T @ cam; res['turned'] = round(float(np.degrees(y)))
    Q[..., 0] -= cam[0]; Q[..., 2] -= cam[2]
    ce = ok & (V[..., 1] < -.8) & (Q[..., 1] > 1.9); res['camera_height'] = round(float(cam[1]), 2); res['fov'] = round(float(2 * np.degrees(np.arctan(.5 / K[0, 0]))))
    if ce.sum() > 500: hh = np.histogram(Q[ce][:, 1], 200, (1.9, 11.9))[0]; res['ceiling'] = round(1.9 + (int(hh.argmax()) + .5) * .05, 2)
    # clear width: nearest upright things left and right of the camera, 3 to 8 m ahead
    side = wall & (Q[..., 2] > 2) & (Q[..., 2] < 9) & (Q[..., 1] > .5) & (Q[..., 1] < 1.9)
    for nm, q in (('left', -Q[..., 0]), ('right', Q[..., 0])):
        d = q[side & (q > .3) & (abs(V[..., 0]) > .8)]
        if len(d) > 300: hh = np.histogram(d, 100, (0, 20))[0]; res['wall_' + nm] = round((int(hh.argmax()) + .5) * .2, 1)
    # things: the largest group of points at one distance inside the box
    things = []
    for bx in job.get('boxes', []):
        x0, y0, x1, y1 = bx['box']; sl = (slice(int(min(y0, y1) * h / 1000), int(np.ceil(max(y0, y1) * h / 1000))), slice(int(min(x0, x1) * w / 1000), int(np.ceil(max(x0, x1) * w / 1000)))); m = ok[sl]; q = Q[sl][m]; v = V[sl][m]
        keep = ~((q[:, 1] < .06) & (v[:, 1] > .7)); q = q[keep]
        if len(q) < 60: things.append({'name': bx['name'], 'error': 'too few points: make the box larger'}); continue
        d = np.hypot(q[:, 0], q[:, 2]); e = np.sort(d); i = min(len(e) - 1, int(len(e) * .5)); near = e[i]; step = max(.25, .06 * near); lo = hi = i
        while lo > 0 and e[lo] - e[max(0, lo - max(3, len(e) // 200))] < step: lo -= max(3, len(e) // 200); lo = max(lo, 0)
        while hi < len(e) - 1 and e[min(len(e) - 1, hi + max(3, len(e) // 200))] - e[hi] < step: hi = min(len(e) - 1, hi + max(3, len(e) // 200))
        g = q[(d >= e[lo]) & (d <= e[hi])]; A, B = np.percentile(g, 1.5, 0), np.percentile(g, 98.5, 0)
        # what a camera cannot tell: a thing seen along its face, only a strip of it, or several things at once
        wd, dp, ah = float(B[0] - A[0]), float(B[2] - A[2]), float(np.median(g[:, 2])); seen = abs(x1 - x0) / 1000 / K[0, 0] * ah
        if dp > 4 and ah > 8: things.append({'name': bx['name'], 'box': bx['box'], 'error': f'no size: {ah:.0f} m away, and the box holds things at several distances. Take one that is nearer'}); continue
        if wd < .35 * seen and dp < .6 * seen or min(wd, dp) < .03 and max(wd, dp) < .3: things.append({'name': bx['name'], 'box': bx['box'], 'error': f'no size: only a strip of {wd:.2f} m of it is seen, the rest is hidden. Take a photograph that shows it whole'}); continue
        if dp > 2.5 * wd: things.append({'name': bx['name'], 'box': bx['box'], 'along': round(dp, 2), 'height': round(float(B[1] - max(0, A[1] if A[1] > .15 else 0)), 2), 'foot': round(float(A[1]) if A[1] > .15 else 0, 2), 'right': round(float((A[0] + B[0]) / 2), 2), 'ahead': round(float(A[2]), 2), 'top': round(float(B[1]), 2), 'width': None, 'depth_seen': round(dp, 2)}); continue
        things.append({'name': bx['name'], 'box': bx['box'], 'width': round(float(B[0] - A[0]), 2), 'height': round(float(B[1] - max(0, A[1] if A[1] > .15 else 0)), 2), 'foot': round(float(A[1]) if A[1] > .15 else 0, 2), 'depth_seen': round(float(B[2] - A[2]), 2), 'right': round(float((A[0] + B[0]) / 2), 2), 'ahead': round(float(A[2]), 2), 'top': round(float(B[1]), 2)})
    res['things'] = things
    # the sheet: photograph with a grid in thousandths, plan with a grid in metres
    far = float(np.clip(np.percentile(Q[ok][:, 2], 96), 8, 30)); X = float(np.clip(np.percentile(abs(Q[ok & (Q[..., 1] < 2.2)][:, 0]), 97) + 1, 5, 16)); px = 900 / far; A = np.full((900, int(2 * X * px), 3), 255, np.uint8); g = ok & (abs(Q[..., 0]) < X) & (Q[..., 2] > 0) & (Q[..., 2] < far)
    for sel, mul in ((g & (Q[..., 1] < .12), .35), (g & (Q[..., 1] > .25) & (Q[..., 1] < 2), 1)):
        q = Q[sel]; u = ((q[:, 0] + X) * px).astype(int).clip(0, A.shape[1] - 1); v = ((far - q[:, 2]) * px).astype(int).clip(0, 899); col = (im[sel] * mul + 255 * (1 - mul)).astype(np.uint8)
        A[v, u] = col
        if mul == 1: A[(v + 1).clip(0, 899), u] = col; A[v, (u + 1).clip(0, A.shape[1] - 1)] = col
    f = cv2.FONT_HERSHEY_SIMPLEX
    for i in range(-int(X), int(X) + 1): cv2.line(A, (int((i + X) * px), 0), (int((i + X) * px), 899), (150, 150, 150) if i % 5 == 0 else (226, 226, 226), 1); i % 5 == 0 and cv2.putText(A, f'{i}', (int((i + X) * px) + 3, 895), f, .55, (0, 0, 200), 2)
    for i in range(int(far) + 1): cv2.line(A, (0, int(899 - i * px)), (A.shape[1], int(899 - i * px)), (150, 150, 150) if i % 5 == 0 else (226, 226, 226), 1); i % 5 == 0 and cv2.putText(A, f'{i} m', (4, int(894 - i * px)), f, .55, (0, 0, 200), 2)
    cv2.circle(A, (int(X * px), 893), 8, (0, 0, 255), -1); pic = im.copy(); pic = cv2.resize(pic, (round(w * 900 / h), 900)); W2 = pic.shape[1]
    for i in range(1, 10):
        for p0, p1 in (((W2 * i // 10, 0), (W2 * i // 10, 900)), ((0, 90 * i), (W2, 90 * i))): over = pic.copy(); cv2.line(over, p0, p1, (255, 255, 255), 1); pic = cv2.addWeighted(over, .55, pic, .45, 0)
        cv2.putText(pic, str(i * 100), (W2 * i // 10 + 3, 16), f, .5, (0, 255, 255), 2); cv2.putText(pic, str(i * 100), (3, 90 * i - 4), f, .5, (0, 255, 255), 2)
    for t_ in things:
        if 'error' in t_: continue
        x0, y0, x1, y1 = t_['box']; cv2.rectangle(pic, (int(x0 * W2 / 1000), int(y0 * .9)), (int(x1 * W2 / 1000), int(y1 * .9)), (0, 0, 255), 2); cv2.putText(pic, t_['name'], (int(x0 * W2 / 1000) + 4, int(y0 * .9) + 20), f, .6, (0, 0, 255), 2)
        cx, cz = int((t_['right'] + X) * px), int(899 - t_['ahead'] * px); hw = int((t_['width'] or .1) * px / 2); cv2.rectangle(A, (cx - hw, int(cz - max(.05, t_['depth_seen']) * px)), (cx + hw, cz), (0, 0, 255), 2); cv2.putText(A, t_['name'], (cx + hw + 3, cz), f, .5, (0, 0, 255), 2)
    cv2.imwrite(job['out'] + '.jpg', np.hstack([pic, np.zeros((900, 6, 3), np.uint8), A]), [cv2.IMWRITE_JPEG_QUALITY, 88]); print(json.dumps(res), flush=True)
