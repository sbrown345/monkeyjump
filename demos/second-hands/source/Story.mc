import Toybox.Lang;

enum { YOU = -1, KNUCKLES, MARLA, REVEREND, DOT, QUARTZ }

typedef Page as [ResourceId?, Number, String];

module Story {
    const NAMES = ["KNUCKLES", "MARLA", "THE REVEREND", "DOT", "MR. QUARTZ"] as Array<String>;

    function before(chapter as Number) as Array<Page> {
        if (chapter != 0) { return [] as Array<Page>; }
        return [
            [Rez.Drawables.PanelShop, YOU, "You buy a dead watch for pocket change at a pawn shop."],
            [Rez.Drawables.PanelShop, YOU, "The owner asks if you've heard of the Second Hands."],
            [Rez.Drawables.PanelVan, YOU, "Back in 1979 they were running late for their biggest gig."],
            [Rez.Drawables.PanelVan, YOU, "Their drummer kept saying they had a minute to spare."],
            [Rez.Drawables.PanelShop, YOU, "His watch still says it's a minute to midnight."],
            [Rez.Drawables.PanelShop, YOU, "You pick up an old guitar and the watch counts you in."]
        ] as Array<Page>;
    }

    function after(chapter as Number) as Array<Page> {
        if (chapter == 0) {
            return [
                [null, KNUCKLES, "Marla, wake up! We've got a guitar player!"],
                [null, KNUCKLES, "I've been counting us in for years, kid!"],
                [null, KNUCKLES, "Did you know a watch could be haunted?"],
                [null, KNUCKLES, "I didn't till the whole band got stuck in mine!"],
                [null, KNUCKLES, "Can we share that tiny speaker with you?"],
                [null, KNUCKLES, "I'll play drums between your notes!"]
            ] as Array<Page>;
        }
        if (chapter == 1) {
            return [
                [null, MARLA, "Knuckles must like you. He counted us in way too fast."],
                [null, KNUCKLES, "I was in a hurry to hear you play bass again!"],
                [null, MARLA, "That's what he said at his audition."],
                [null, MARLA, "I hired him on the spot. Let's see how you do."]
            ] as Array<Page>;
        }
        if (chapter == 2) {
            return [
                [null, REVEREND, "Lord, I hope my organ's still in tune!"],
                [null, QUARTZ, "Reverend, I can hear you through the glass."],
                [null, REVEREND, "Then you can hear me asking you to let us out, Mr. Quartz."],
                [null, QUARTZ, "I shall keep you here, playing exactly sixty beats a minute."],
                [null, QUARTZ, "Any faster and the hands will slip through my fingers!"],
                [null, REVEREND, "Brother Knuckles, how fast can we take the next hymn?"]
            ] as Array<Page>;
        }
        if (chapter == 3) {
            return [
                [null, QUARTZ, "I can't seem to stop my foot from tapping."],
                [null, DOT, "Then get it off my microphone cord!"],
                [null, KNUCKLES, "Dot, I thought I'd never hear you sing again!"],
                [null, DOT, "Get me a box so I can see past the front row!"],
                [null, KNUCKLES, "It's midnight, kid. We play this gig and then we're gone for good."],
                [null, DOT, "When it's just you, play that tune from the shop for me."]
            ] as Array<Page>;
        }
        return [
            [Rez.Drawables.PanelGoodbye, YOU, "You keep waving long after they've gone."],
            [Rez.Drawables.PanelDawn, YOU, "All the way home you think of things you meant to tell them."],
            [Rez.Drawables.PanelDawn, YOU, "At dawn you pick up the guitar again."],
            [Rez.Drawables.PanelDawn, YOU, "Your watch counts you in a little too fast."]
        ] as Array<Page>;
    }
}
