import json,urllib.request,os,sys
from concurrent.futures import ThreadPoolExecutor
UA={'User-Agent':'ember-game-build/1.0'}
def get(u,p):
    if os.path.exists(p) and os.path.getsize(p)>0: return
    os.makedirs(os.path.dirname(p),exist_ok=True)
    for a in range(3):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=120).read(); open(p,'wb').write(r); return
        except Exception as e: err=e
    print('FAIL',u,err)
def files(i):
    p=f'meta/{i}.json'
    if not os.path.exists(p): get(f'https://api.polyhaven.com/files/{i}',p)
    return json.load(open(p))
jobs=[]
def tex(i,res='2k',maps=('Diffuse','nor_gl')):
    f=files(i)
    for m in maps:
        if m not in f: print('no',m,i,list(f)[:12]); continue
        jobs.append((f[m][res]['jpg']['url'],f'tex/{i}_{m}.jpg'))
def model(i,res='1k'):
    f=files(i)['gltf'][res]['gltf']; jobs.append((f['url'],f'models/{i}/{i}.gltf'))
    for k,v in f['include'].items(): jobs.append((v['url'],f'models/{i}/{k}'))
def hdri(i,res='4k'):
    f=files(i)['hdri'][res]; k='hdr' if 'hdr' in f else 'exr'; jobs.append((f[k]['url'],f'hdr/{i}.{k}'))
for t in 'forrest_ground_01 snow_02 seaside_rock red_sand sand_03 coast_sand_05 rock_ground_02 leaves_forest_ground brown_mud_leaves_01 gravel_floor_03 leafy_grass burned_ground_01'.split(): tex(t)
for t in 'pine_bark jolcham_oak_bark_01 bark_willow_02 bark_brown_02'.split(): tex(t,'2k',('Diffuse','nor_gl','Displacement'))
for m in 'garden_gloves_01 sweet_potato pot_enamel_01 fern_02 rock_moss_set_01 namaqualand_boulder_04 rock_09 moon_rock_04 wooden_lantern_01 rubber_boots tree_stump_01'.split(): model(m)
for m in 'dead_tree_trunk dead_quiver_trunk'.split(): model(m,'2k')
for h in 'misty_pines snowy_forest_path_01 rogland_clear_night qwantani_dusk_2 ingwe_beach_dusk_2 small_cave autumn_forest_04 rainforest_trail horn-koppe_snow satara_night pond_bridge_night'.split(): hdri(h)
print(len(jobs),'files')
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda j:get(*j),jobs))
