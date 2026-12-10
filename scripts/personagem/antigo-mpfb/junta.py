import sys
from PIL import Image
b = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 4
ims = [Image.open(b.replace('.png', f'_{k}.png')) for k in range(n)]
o = Image.new('RGB', (sum(i.width for i in ims), ims[0].height), 'white'); x = 0
for i in ims: o.paste(i, (x, 0)); x += i.width
o.save(b.replace('.png', '_all.png'))
