# r+ mode with explicit flush; also the previous read showed stale content,
# suggesting the earlier replace already succeeded — verify FIRST.
p = 'supabase/functions/analyse-food/index.ts'
data = open(p, 'rb').read()
BS = b'\x08'
print('count:', data.count(BS))
i = data.find(BS)
if i >= 0:
    out = data[:i] + b'\b' + data[i+1:]
    with open(p, 'wb') as f:
        f.write(out)
        f.flush()
import os
os.sync()
data2 = open(p, 'rb').read()
print('after: count =', data2.count(BS))
i2 = data2.find(b'\s*g\b/')
print('context:', repr(data2[i2-30:i2+10]))
