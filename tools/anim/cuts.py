"""The cut list for retarget.py: which recording, which frames, which corrections. All frame numbers are numbers of the file.
rec: (recording, first frame, last frame), first > last = played backwards; then: more pieces (recording, from, to, frames of blending, own options)
kind: 'once' (default), 'gait' (walk or run cycle, from one touch-down of the left foot to the next), 'loop' (on the spot; find = shortest and longest length in seconds)
heading: what becomes "forward": 'move', 'begin', 'end' (direction of travel), 'face', 'face_end' (where he looks) or degrees; stay: he does not travel at all
jump: free flight is taken out (1 or a frame in the middle of the flight); land: frame of the touch-down if it is not a foot; ledge: height of the place he jumps from
levels: heights of the steps he stands on; climb: (from, to) the root rises to the upper step; up: puts a piece higher
hands: 'auto' or a list of (side, from, to[, height]) = this hand leans on something; lay: (from, to) = he lies on the floor; plant: contacts of the feet given by hand
rate: played faster; gain: larger or smaller swing around the mean pose; tilt, bend, head: extra pitch of the whole trunk, the back, the head in degrees; out: arms further out
mirror: left <-> right; marks: {name: frame}; note: shown in `src`"""

# pitch of hips, lower back, back, chest, neck and head when the recorded person stands straight (degrees)
NEUTRAL = {
    '49': [15.4, 4.4, -1.2, -0.9, 11.5, 23.0],
    '81': [10.2, 1.1, -3.9, -4.1, -10.1, -20.5],
    '82': [5.6, 0.7, -2.0, -1.9, 2.1, 2.2],
    '83': [25.5, -2.6, -5.7, 6.7, -0.3, -1.8],
    '88': [8.1, 3.0, 2.8, 4.6, 5.4, 8.0],
    '90': [4.5, -2.1, -4.4, -2.4, 1.5, 2.1],
    '104': [0.3, 4.7, 5.6, 4.3, 8.9, 20.6],
    '127': [2.9, 9.8, 6.5, 1.0, -3.3, 5.2],
    '128': [1.0, 3.9, 0.8, -4.0, -1.7, 10.2],
    '135': [2.9, 16.7, 15.3, 5.1, 9.0, 10.6],
    '137': [2.9, 1.8, 0.7, -3.2, -2.4, -5.8],
    '139': [4.2, -1.1, -0.3, 5.5, 17.8, 30.0],
    '140': [17.6, 34.8, 36.9, 29.4, 21.0, 27.0],
}

CALM = {n: .45 for n in ('pelvis', 'spine', 'neck', 'Head', 'clav', 'upper', 'lower', 'hand', 'thigh', 'calf', 'foot', 'hips')}

CUTS = {
    # from standing to running and back
    'idle': dict(rec=('137_41', 251, 977), kind='loop', gain=CALM, note='calmer: 45 % of the movement'),
    'start': dict(rec=('104_54', 78, 244), heading='end'),
    'stop': dict(rec=('127_17', 1, 140), heading='begin'),
    'skid': dict(rec=('127_05', 2, 232), heading='begin'),
    'pivot': dict(rec=('139_12', 376, 560), heading='end'),
    # jumps
    'jump_stand': dict(rec=('49_02', 484, 584), then=[('49_02', 730, 936, 16)], jump=1, heading='face'),
    'jump_run': dict(rec=('127_26', 28, 236), jump=1),
    'leap': dict(rec=('49_05', 4, 157), jump=1),
    'drop': dict(rec=('82_02', 1170, 1400), jump=1230, levels=(0, .2, .86), ledge=.86, heading='face'),
    'land_hard': dict(rec=('82_03', 1380, 1800), jump=1440, levels=(0, .2, .86), ledge=.86, heading='face'),
    # over, under and up
    'over': dict(rec=('127_25', 14, 212), jump=1),
    'duck': dict(rec=('127_29', 2, 209)),
    'duck_low': dict(rec=('127_38', 2, 190), hands='auto'),
    'climb_up': dict(rec=('81_15', 1822, 1496), then=[('139_16', 288, 450, 24, dict(up=.695, rate=1.35))], levels=(0, .695), rate=2.4, climb=(1760, 1500), hands=[('l', 1805, 1506, .695), ('r', 1805, 1506, .695)], heading='face', note='climbing down played backwards, 2.4 x faster'),
    # acrobatics
    'roll': dict(rec=('128_11', 4, 240), hands=[('l', 74, 94), ('r', 80, 96), ('l', 148, 170)], lay=[(108, 176)]),
    'dive_roll': dict(rec=('127_24', 1, 252), hands=[('l', 94, 114), ('r', 96, 114), ('l', 154, 188)], lay=[(118, 178)]),
    'roll_stop': dict(rec=('128_10', 4, 300), hands=[('l', 90, 112), ('r', 86, 104), ('r', 172, 232), ('l', 210, 248)], lay=[(120, 226)]),
    'flip_back': dict(rec=('88_01', 20, 130), jump=1, heading='face'),
    'flip_front': dict(rec=('88_01', 130, 20), jump=1, heading='face', note='back flip played backwards'),
    'flip_side': dict(rec=('90_08', 176, 264), jump=1, heading=-91.),
    'spin360': dict(rec=('83_62', 150, 340), jump=1, heading='face'),
    'spin360_r': dict(rec=('83_64', 285, 470), jump=1, heading='face'),
    'cartwheel': dict(rec=('49_06', 165, 372), hands='auto'),
    'handspring': dict(rec=('90_11', 1, 85), hands='auto'),
    'combo': dict(rec=('88_05', 1, 146), hands='auto'),
    # fights
    'kick': dict(rec=('135_07', 72, 215), heading='face', marks=dict(hit=122)),
    'kick_front': dict(rec=('135_04', 745, 905), heading='face', marks=dict(hit=812)),
    'kick_spin': dict(rec=('88_06', 4, 140), jump=75, heading='face_end', marks=dict(hit=72)),
    'getup_back': dict(rec=('140_09', 100, 570), rate=1.7, hands='auto', lay=[(100, 380)], heading='face_end', note='1.7 x faster'),
    'getup_back2': dict(rec=('139_18', 128, 560), rate=1.5, hands='auto', lay=[(128, 330)], heading='face_end', note='1.5 x faster'),
    'getup_front': dict(rec=('139_16', 150, 455), rate=1.25, hands='auto', lay=[(150, 262)], heading='face_end', note='1.25 x faster'),
    'stumble': dict(rec=('104_13', 50, 200)),
    'knock_back': dict(rec=('90_18', 62, 200), lay=[(130, 200)], heading='face'),
}
