import Toybox.Lang;
import Toybox.WatchUi;

const PEEL_NAMES = ["Finished", "Mesh", "Picture numbers"] as Array<String>;
const CROWDS = [6, 12, 20, 30, 45] as Array<Number>;

// What the demo can show about itself, and what can be changed about the scene while it runs.
class DebugMenu extends WatchUi.Menu2 {
    function initialize(view as Vitrine2View, scene as Scene) {
        Menu2.initialize({:title => "Debug"});
        addItem(new WatchUi.ToggleMenuItem("Stats", null, :stats, view.showsStats(), null));
        addItem(new WatchUi.MenuItem("Show", PEEL_NAMES[scene.peeled], :show, null));
        addItem(new WatchUi.MenuItem("Objects", scene.props.size().toString(), :objects, null));
        addItem(new WatchUi.ToggleMenuItem("Place lamp", "By tapping the table", :lamp, view.placing, null));
    }
}

class DebugMenuInput extends WatchUi.Menu2InputDelegate {
    private var mView as Vitrine2View;
    private var mScene as Scene;
    private var mCrowd as Number = 0;

    function initialize(view as Vitrine2View, scene as Scene) {
        Menu2InputDelegate.initialize();
        mView = view;
        mScene = scene;
        while (mCrowd < CROWDS.size() - 1 && CROWDS[mCrowd] < scene.props.size()) { mCrowd++; }
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :stats) {
            mView.showStats((item as WatchUi.ToggleMenuItem).isEnabled());
        } else if (id == :show) {
            mScene.show((mScene.peeled + 1) % PEEL_NAMES.size());
            item.setSubLabel(PEEL_NAMES[mScene.peeled]);
        } else if (id == :objects) {
            mCrowd = (mCrowd + 1) % CROWDS.size();
            mView.crowd(CROWDS[mCrowd]);
            item.setSubLabel(mScene.props.size().toString());
        } else if (id == :lamp) {
            mView.placeLamp((item as WatchUi.ToggleMenuItem).isEnabled());
        }
    }
}
