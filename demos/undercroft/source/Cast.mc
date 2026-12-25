import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

const NEAREST_THING = 0.3;
const HINGE = 0.04;
const NO_GLOW = [0, 0, 0] as Array<Number>;
const ITEM_SPRITES = [SPRITE_OIL, SPRITE_KEY, SPRITE_NOTE] as Array<Number>;
const ITEM_LIFT = [0.0, 0.12, 0.02] as Array<Float>;
// Things catch more of the lantern than the walls do, or they would be lost against them.
const THING_LIGHT = 1.25;
const POOL_WIDE = [300, 190, 110, 70] as Array<Number>;
const POOL_TALL = [100, 56, 28, 16] as Array<Number>;
const BEAMS = 5;
const BEAM_TALLEST = 250.0;
const BEAM_SHRINKS = 0.74;
const RINGS = 12;
// A thing is out of the view where it is less than this part of its distance ahead, but for how far the eye and the thing may be from the middles of their squares.
const SIGHT = 0.27;
const ASTRAY = 2.5;
const PETALS = 10;
const GLASS = [[230, 40, 40], [50, 80, 240], [240, 180, 50], [40, 170, 90], [70, 60, 230]] as Array<Array<Number> >;
// A creature's shadow is as long as this many squares, and reaches this far aside for each square the lantern hangs
// to the right. More than is true, or the creature would hide it.
const SHADE_LONG = 1.5;
const SHADE_ASIDE = 3.2;
const SHADE_TO = 5.0;
// How tall a creature stands.
const STANDS_HIGH = 1.2;
// How much of the way to the player's face a lunge covers.
const LUNGES_BY = 0.4;
// At rest it breathes, and sways by this much of its height.
const SWAYS = [0.014, 0.024] as Array<Float>;
const BREATHES = 0.010;


// Everything that stands on the floor, sorted far to near each frame so that Walls can draw it among the walls.
class Cast {
    var farthest as Number = -1;
    private var mKit as Kit;
    private var mWorld as World?;
    private var mThings as Array<Door or Enemy or Item or Stand or Array<Number> > = [] as Array<Door or Enemy or Item or Stand or Array<Number> >;
    private var mAways as Array<Number> = [] as Array<Number>;
    // Those of them that keep their place, for the square and the eighth of a turn the viewer is in, and how many items there were.
    private var mStill as Array<Door or Enemy or Item or Stand or Array<Number> > = [] as Array<Door or Enemy or Item or Stand or Array<Number> >;
    private var mStillAways as Array<Number> = [] as Array<Number>;
    private var mStillCell as Number = -1;
    private var mStillSector as Number = -1;
    private var mLookX as Float = 0.0;
    private var mLookY as Float = 1.0;
    private var mStillItems as Number = 0;
    private var mNext as Number = 0;
    private var mMatrix as Graphics.AffineTransform = new Graphics.AffineTransform();
    private var mLook as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode };
    // For one picture out of a strip.
    private var mPart as { :transform as Graphics.AffineTransform, :tintColor as Graphics.ColorType, :filterMode as Graphics.FilterMode, :bitmapX as Number, :bitmapY as Number, :bitmapWidth as Number, :bitmapHeight as Number };
    // By kind of lamp, then size.
    private var mPools as Array<Array<Graphics.BufferedBitmap> > = [] as Array<Array<Graphics.BufferedBitmap> >;
    private var mBeams as Array<Graphics.BufferedBitmap> = [] as Array<Graphics.BufferedBitmap>;

    function initialize(kit as Kit) {
        mKit = kit;
        mLook = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR};
        mPart = {:transform => mMatrix, :tintColor => 0xFFFFFF, :filterMode => Graphics.FILTER_MODE_BILINEAR, :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 1, :bitmapHeight => 1};
        for (var kind = 0; kind < 2; kind++) {
            var sizes = [] as Array<Graphics.BufferedBitmap>;
            for (var i = 0; i < POOL_WIDE.size(); i++) { sizes.add(pool(kind == 0 ? CANDLE_LIGHT : GRATE_LIGHTS[kit.floor], POOL_WIDE[i], POOL_TALL[i], kind == 1 && kit.floor == LEVELS - 1)); }
            mPools.add(sizes);
        }
        var tall = BEAM_TALLEST;
        for (var i = 0; i < BEAMS; i++) {
            mBeams.add(beam(tall.toNumber()));
            tall *= BEAM_SHRINKS;
        }
    }

    private function blank(wide as Number, tall as Number) as Graphics.BufferedBitmap {
        var picture = Graphics.createBufferedBitmap({:width => wide, :height => tall, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL}).get() as Graphics.BufferedBitmap;
        var dc = picture.getDc();
        dc.setColor(0x000000, 0x000000);
        dc.clear();
        return picture;
    }

    private function dim(colour as Array<Number>, much as Float) as Number {
        return (colour[0] * much).toNumber() << 16 | (colour[1] * much).toNumber() << 8 | (colour[2] * much).toNumber();
    }

    private function pool(colour as Array<Number>, wide as Number, tall as Number, glass as Boolean) as Graphics.BufferedBitmap {
        var picture = blank(wide, tall);
        var dc = picture.getDc();
        for (var ring = 1; ring <= RINGS; ring++) {
            var part = ring.toFloat() / RINGS;
            dc.setColor(dim(colour, part * part * 0.5), Graphics.COLOR_TRANSPARENT);
            dc.fillEllipse(wide / 2, tall / 2, wide / 2 * (1.04 - part), tall / 2 * (1.04 - part));
        }
        for (var i = 0; glass && i < 2 * PETALS; i++) {
            var angle = TAU * i / PETALS + (i < PETALS ? 0 : TAU / PETALS / 2);
            var out = i < PETALS ? 0.72 : 0.36;
            for (var ring = 1; ring <= 4; ring++) {
                var size = (i < PETALS ? 0.19 : 0.13) * (1.2 - 0.2 * ring);
                dc.setColor(dim(GLASS[i % GLASS.size()], 0.16 * ring), Graphics.COLOR_TRANSPARENT);
                dc.fillEllipse(wide / 2 * (1 + out * Math.cos(angle)), tall / 2 * (1 + out * Math.sin(angle)), wide / 2 * size + 1, tall / 2 * size + 1);
            }
        }
        return picture;
    }

    // Moonlight through a grate, wider at the foot.
    private function beam(tall as Number) as Graphics.BufferedBitmap {
        var wide = tall * 2 / 5;
        var picture = blank(wide, tall);
        var dc = picture.getDc();
        for (var ring = 0; ring < 6; ring++) {
            var part = 1 - ring / 6.0;
            dc.setColor(dim(GRATE_LIGHTS[mKit.floor], 0.09 + 0.07 * ring), Graphics.COLOR_TRANSPARENT);
            dc.fillPolygon([[wide * (0.5 - 0.22 * part), 0], [wide * (0.5 + 0.22 * part), 0], [wide * (0.5 + 0.48 * part), tall], [wide * (0.5 - 0.48 * part), tall]] as Array<Graphics.Point2D>);
        }
        return picture;
    }

    function gather(world as World, x as Float, y as Float, sector as Number) as Void {
        var column = x.toNumber();
        var row = y.toNumber();
        var cell = row * LEVEL_WIDE + column;
        var sees = world.level.sees[cell];
        mNext = 0;
        farthest = -1;
        mThings = [] as Array<Door or Enemy or Item or Stand or Array<Number> >;
        mAways = [] as Array<Number>;
        if (sees == null) { return; }
        if (cell != mStillCell || sector != mStillSector || world != mWorld || world.items.size() != mStillItems) {
            mWorld = world;
            mStillCell = cell;
            mStillSector = sector;
            var way = (sector + 0.5) * TAU / SECTORS;
            mLookX = Math.sin(way).toFloat();
            mLookY = Math.cos(way).toFloat();
            mStillItems = world.items.size();
            still(world, column, row, sees);
            mStill = mThings;
            mStillAways = mAways;
        }
        mThings = mStill.slice(0, null);
        mAways = mStillAways.slice(0, null);
        var enemies = world.enemies;
        for (var i = 0; i < enemies.size(); i++) { add(enemies[i], enemies[i].x.toNumber(), enemies[i].y.toNumber(), column, row, sees); }
        var omens = world.omens;
        for (var i = 0; i < omens.size(); i++) { add(omens[i], omens[i].x.toNumber(), omens[i].y.toNumber(), column, row, sees); }
        if (mAways.size() > 0) { farthest = mAways[0]; }
    }

    private function still(world as World, column as Number, row as Number, sees as Array<Number>) as Void {
        var lamps = world.level.lamps;
        for (var i = 0; i < lamps.size(); i++) { add(lamps[i], lamps[i][1], lamps[i][2], column, row, sees); }
        var items = world.items;
        for (var i = 0; i < items.size(); i++) { add(items[i], items[i].x, items[i].y, column, row, sees); }
        var stands = world.level.stands;
        for (var i = 0; i < stands.size(); i++) { add(stands[i], stands[i].x, stands[i].y, column, row, sees); }
        var doors = world.doors;
        for (var i = 0; i < doors.size(); i++) { add(doors[i], doors[i].x, doors[i].y, column, row, sees); }
    }

    private function add(thing as Door or Enemy or Item or Stand or Array<Number>, x as Number, y as Number, column as Number, row as Number, sees as Array<Number>) as Void {
        var cell = y * LEVEL_WIDE + x;
        if ((sees[cell / 32] >> (cell % 32) & 1) == 0) { return; }
        var away = (x - column).abs() + (y - row).abs();
        if ((x - column) * mLookX + (y - row) * mLookY < SIGHT * away - ASTRAY) { return; }
        var things = mThings;
        var aways = mAways;
        var at = things.size();
        things.add(thing);
        aways.add(away);
        while (at > 0 && aways[at - 1] < away) {
            things[at] = things[at - 1];
            aways[at] = aways[at - 1];
            at--;
        }
        things[at] = thing;
        aways[at] = away;
    }

    // Draws whatever stands farther off than this. Returns how far the next one is.
    function drawPast(dc as Graphics.Dc, walls as Walls, light as Light, away as Number) as Number {
        var things = mThings;
        var aways = mAways;
        var many = things.size();
        while (mNext < many && aways[mNext] > away) {
            var thing = things[mNext];
            mNext++;
            if (thing instanceof Stand) {
                stand(dc, walls, light, thing);
            } else if (thing instanceof Door) {
                door(dc, walls, light, thing);
            } else if (thing instanceof Item) {
                sprite(dc, walls, light, thing.x + 0.5, thing.y + 0.5, ITEM_LIFT[thing.kind], ITEM_SPRITES[thing.kind]);
            } else if (thing instanceof Enemy) {
                enemy(dc, walls, light, thing);
            } else {
                lamp(dc, walls, light, thing as Array<Number>);
            }
        }
        return mNext < many ? aways[mNext] : -1;
    }

    // It swings north or east on its west or south edge.
    private function door(dc as Graphics.Dc, walls as Walls, light as Light, d as Door) as Void {
        var s = Math.sin(d.open * QUARTER).toFloat();
        var c = Math.cos(d.open * QUARTER).toFloat();
        var dx = d.x + (d.across ? HINGE : 0.5) - walls.x;
        var dy = d.y + (d.across ? 0.5 : HINGE) - walls.y;
        var alongX = d.across ? c : s;
        var alongY = d.across ? s : c;
        var x0 = dx * walls.cos - dy * walls.sin;
        var z0 = dx * walls.sin + dy * walls.cos;
        var ax = alongX * walls.cos - alongY * walls.sin;
        var az = alongX * walls.sin + alongY * walls.cos;
        // Seen from behind, its right end is the left one.
        if (x0 * (z0 + az) > (x0 + ax) * z0) {
            x0 += ax;
            z0 += az;
            ax = -ax;
            az = -az;
        }
        walls.wall(dc, d.gate ? GATE_PART : DOOR_PART, x0, z0, ax, az, light, NO_GLOW, -1);
    }

    private function enemy(dc as Graphics.Dc, walls as Walls, light as Light, e as Enemy) as Void {
        var dx = e.x - walls.x;
        var dy = e.y - walls.y;
        var east = Math.sin(e.turned).toFloat();
        var north = Math.cos(e.turned).toFloat();
        // How far it faces to the right of the line from it to the viewer.
        var yaw = (Math.round(Math.atan2(east * dy - north * dx, -east * dx - north * dy) * YAWS / TAU).toNumber() + YAWS) % YAWS;
        var picture = LOOKS[e.kind][e.act][e.phase * YAWS + yaw];
        if (picture < 0) { picture = LOOKS[e.kind][ACT_WALK][e.stride(ACT_WALK) * YAWS + yaw]; }
        if (e.mood == MOOD_LUNGE) {
            var part = 1 - e.moodFor.toFloat() / LUNGE_MS;
            var nearer = 1 - LUNGES_BY * part * part;
            dx *= nearer;
            dy *= nearer;
        }
        var ahead = dx * walls.sin + dy * walls.cos;
        var aside = dx * walls.cos - dy * walls.sin;
        if (ahead < NEAREST_THING || aside.abs() > ahead + 1) { return; }
        shade(dc, walls, light, e, aside, ahead);
        var from = FRAMES[e.kind][picture];
        var scale = walls.focal / ahead;
        var grow = scale / from[6].toFloat();
        var tall = grow;
        var lean = 0.0;
        if (e.act == ACT_STAND || e.act == ACT_SEARCH || e.act == ACT_STARE) {
            tall *= 1 + BREATHES * Math.sin(e.age * 0.0026).toFloat();
            lean = grow * SWAYS[e.kind] * Math.sin(e.age * 0.0015).toFloat();
        }
        var floor = from[5].toFloat();
        var left = walls.middle + aside * scale - grow * from[4].toFloat() + lean * floor;
        var top = walls.horizon + EYE * scale - tall * floor;
        var tint = light.on((mWorld as World).level, aside, ahead, e.x, e.y, THING_LIGHT);
        if (tint != 0) {
            mMatrix.setMatrix([grow, -lean, left - grow * (from[1] as Number), 0.0, tall, top]);
            mPart[:tintColor] = tint;
            mPart[:bitmapX] = from[1] as Number;
            mPart[:bitmapWidth] = from[2] as Number;
            mPart[:bitmapHeight] = from[3] as Number;
            dc.drawBitmap2(0, 0, mKit.creatures[e.kind][from[0] as Number], mPart);
        }
        var eyes = FRAME_EYES[e.kind][picture];
        if (eyes == null || ahead < 0.6 || (e.act != ACT_GLARE && (e.age + 1900) % 3700 < 140)) { return; }
        for (var i = 0; i < eyes.size(); i += 2) { shine(dc, light, left + grow * eyes[i] - lean * eyes[i + 1], top + tall * eyes[i + 1], 0.012 * scale); }
    }

    // Its shadow lies on the floor, away from the lantern, and swings as the lantern does.
    private function shade(dc as Graphics.Dc, walls as Walls, light as Light, e as Enemy, aside as Float, ahead as Float) as Void {
        if (!(mWorld as World).burns() || ahead < 0.7 || ahead > SHADE_TO * light.spread) { return; }
        var outline = SHADE_OF[e.kind][e.act][e.phase];
        var picture = mKit.shades[e.kind][outline];
        var long = SHADE_LONG * SHADE_HIGH[e.kind][outline] / STANDS_HIGH;
        var from = aside - light.aside * SHADE_ASIDE;
        var far = Math.sqrt(from * from + ahead * ahead).toFloat();
        // Where the shadow of its head lies.
        var headAside = aside + from / far * long;
        var headAhead = ahead + ahead / far * long;
        var scale = walls.focal / ahead;
        var wide = picture.getWidth();
        var tall = picture.getHeight();
        var footX = walls.middle + aside * scale;
        var footY = walls.horizon + EYE * scale;
        var leanX = (footX - walls.middle - headAside * walls.focal / headAhead) / tall;
        var leanY = EYE * (scale - walls.focal / headAhead) / tall;
        var across = scale * SHADE_HIGH[e.kind][outline] / tall;
        mMatrix.setMatrix([across, leanX, footX - across * wide / 2 - leanX * tall, 0.0, leanY, footY - leanY * tall + 2]);
        mLook[:tintColor] = 0xFFFFFF;
        dc.drawBitmap2(0, 0, picture, mLook);
    }

    // Its eyes catch the light long before the rest of it does.
    private function shine(dc as Graphics.Dc, light as Light, x as Float, y as Float, r as Float) as Void {
        var glow = (mWorld as World).burns() && light.red > 0.45 * WARM_RED ? light.red / WARM_RED : 0.45;
        if (glow > 1) { glow = 1.0; }
        dc.setColor(dim([255, 120, 20] as Array<Number>, glow * 0.7), Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x, y, r + 1);
        dc.setColor(dim([255, 230, 130] as Array<Number>, glow), Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x, y, r * 0.55 + 1);
    }

    private function stand(dc as Graphics.Dc, walls as Walls, light as Light, it as Stand) as Void {
        var dx = it.x + 0.5 - walls.x;
        var dy = it.y + 0.5 - walls.y;
        var ahead = dx * walls.sin + dy * walls.cos;
        var aside = dx * walls.cos - dy * walls.sin;
        if (ahead < NEAREST_THING || aside.abs() > ahead + 1) { return; }
        var tint = light.on((mWorld as World).level, aside, ahead, it.x + 0.5, it.y + 0.5, THING_LIGHT);
        if (tint == 0) { return; }
        var how = STANDS[mKit.floor][it.kind];
        var n = how[0];
        if (how[1] > 1) { n += (Math.round(Math.atan2(dx, dy) * how[2] / TAU).toNumber() + how[2]) % how[2] % how[1]; }
        var place = STAND_PLACES[mKit.floor][n];
        var picture = mKit.stands[n];
        var scale = walls.focal / ahead;
        var grow = scale * place[0] / picture.getHeight();
        mMatrix.setMatrix([grow, 0.0, walls.middle + aside * scale - grow * picture.getWidth() * place[2], 0.0, grow, walls.horizon + (EYE - place[1] - place[0]) * scale]);
        mLook[:tintColor] = tint;
        dc.drawBitmap2(0, 0, picture, mLook);
    }

    private function lamp(dc as Graphics.Dc, walls as Walls, light as Light, from as Array<Number>) as Void {
        var x = from[1] + 0.5;
        var y = from[2] + 0.5;
        if (from[0] == 0) {
            sprite(dc, walls, light, x, y, 0.0, SPRITE_CANDLES);
            return;
        }
        var dx = x - walls.x;
        var dy = y - walls.y;
        var ahead = dx * walls.sin + dy * walls.cos;
        if (ahead < 0.5) { return; }
        var scale = walls.focal / ahead;
        var want = scale * walls.high;
        var size = 0;
        var tall = BEAM_TALLEST;
        while (size < BEAMS - 1 && tall * BEAM_SHRINKS > want * 0.95) {
            tall *= BEAM_SHRINKS;
            size++;
        }
        var picture = mBeams[size];
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.drawBitmap(walls.middle + (dx * walls.cos - dy * walls.sin) * scale - picture.getWidth() / 2, walls.horizon + EYE * scale - picture.getHeight(), picture);
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
    }

    // The light of candles and the moon on the floor, before the walls are drawn.
    function pools(dc as Graphics.Dc, walls as Walls) as Void {
        var things = mThings;
        for (var i = 0; i < things.size(); i++) {
            var from = things[i];
            if (!(from instanceof Array)) { continue; }
            var dx = (from as Array<Number>)[1] + 0.5 - walls.x;
            var dy = (from as Array<Number>)[2] + 0.5 - walls.y;
            var ahead = dx * walls.sin + dy * walls.cos;
            if (ahead < 0.5) { continue; }
            var size = ahead < 1.5 ? 0 : ahead < 2.6 ? 1 : ahead < 4 ? 2 : 3;
            var scale = walls.focal / ahead;
            dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
            dc.drawBitmap(walls.middle + (dx * walls.cos - dy * walls.sin) * scale - POOL_WIDE[size] / 2, walls.horizon + EYE * scale - POOL_TALL[size] / 2, mPools[(from as Array<Number>)[0]][size]);
            dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);
        }
    }

    private function sprite(dc as Graphics.Dc, walls as Walls, light as Light, x as Float, y as Float, lift as Float, picture as Number) as Void {
        var dx = x - walls.x;
        var dy = y - walls.y;
        var ahead = dx * walls.sin + dy * walls.cos;
        var aside = dx * walls.cos - dy * walls.sin;
        if (ahead < NEAREST_THING || aside.abs() > ahead + 1) { return; }
        var tint = light.on((mWorld as World).level, aside, ahead, x, y, THING_LIGHT);
        if (tint == 0) { return; }
        var scale = walls.focal / ahead;
        var grow = scale * SPRITE_HIGH[picture] / SPRITE_TALL[picture];
        mMatrix.setMatrix([grow, 0.0, walls.middle + aside * scale - grow * SPRITE_WIDE[picture] * SPRITE_MIDDLE[picture], 0.0, grow, walls.horizon + (EYE - lift - SPRITE_FOOT[picture] - SPRITE_HIGH[picture]) * scale]);
        mLook[:tintColor] = tint;
        dc.drawBitmap2(0, 0, mKit.sprites[picture], mLook);
    }
}
