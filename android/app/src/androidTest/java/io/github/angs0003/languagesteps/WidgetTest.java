package io.github.angs0003.languagesteps;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.os.SystemClock;
import android.text.Layout;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;

/** Runs on an emulator. It draws the real widget inside the app, taps its real buttons and saves pictures of it. */
@RunWith(AndroidJUnit4.class)
public class WidgetTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private Context context;
    private Activity activity;

    @Before
    public void start() {
        context = instrumentation.getTargetContext();
        context.getSharedPreferences(DeckStore.PREFS, Context.MODE_PRIVATE).edit().clear().commit();
        activity = instrumentation.startActivitySync(new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @After
    public void stop() {
        activity.finish();
    }

    private int px(int dp) {
        return Math.round(dp * context.getResources().getDisplayMetrics().density);
    }

    /** Draws the widget at a size in dp. Must run on the main thread. */
    private View draw(Deck deck, int widthDp, int heightDp) {
        FrameLayout parent = new FrameLayout(activity);
        View v = PhraseWidget.views(context, deck, PhraseWidget.layoutFor(widthDp, heightDp)).apply(activity, parent);
        parent.addView(v, new FrameLayout.LayoutParams(px(widthDp), px(heightDp)));
        // Two passes: the automatic text size settles after the first one.
        for (int i = 0; i < 2; i++) {
            v.forceLayout();
            parent.measure(View.MeasureSpec.makeMeasureSpec(px(widthDp), View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(px(heightDp), View.MeasureSpec.EXACTLY));
            parent.layout(0, 0, px(widthDp), px(heightDp));
        }
        return v;
    }

    private void picture(String name, int widthDp, int heightDp) {
        instrumentation.runOnMainSync(() -> {
            View v = draw(DeckStore.load(context), widthDp, heightDp);
            Bitmap bitmap = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            canvas.drawColor(Color.rgb(128, 140, 150)); // stands for the wallpaper
            v.draw(canvas);
            File folder = new File(context.getFilesDir(), "screenshots");
            folder.mkdirs();
            try (FileOutputStream out = new FileOutputStream(new File(folder, name + ".png"))) {
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
            } catch (Exception e) {
                throw new AssertionError(e);
            }
        });
    }

    private void tap(int id) {
        instrumentation.runOnMainSync(() -> assertTrue(draw(DeckStore.load(context), 320, 280).findViewById(id).performClick()));
    }

    private String state() {
        Deck d = DeckStore.load(context);
        return d.lang() + " " + d.index() + " " + d.revealed();
    }

    private void waitFor(String expected) {
        long end = SystemClock.uptimeMillis() + 10_000;
        while (!state().equals(expected) && SystemClock.uptimeMillis() < end) SystemClock.sleep(50);
        assertEquals(expected, state());
    }

    @Test
    public void theWidgetIsOfferedToTheHomeScreen() {
        boolean found = false;
        for (AppWidgetProviderInfo info : AppWidgetManager.getInstance(context).getInstalledProviders()) {
            found |= info.provider.getPackageName().equals(context.getPackageName());
        }
        assertTrue(found);
    }

    @Test
    public void theButtonsWork() {
        waitFor("ja 0 false");
        tap(R.id.main_action);
        waitFor("ja 0 true");
        tap(R.id.main_action);
        waitFor("ja 1 false");
        tap(R.id.back);
        waitFor("ja 0 false");
        tap(R.id.body);
        waitFor("ja 0 true");
        tap(R.id.switch_language);
        waitFor("zh 0 false");
        tap(R.id.main_action);
        waitFor("zh 0 true");
    }

    @Test
    public void listenOpensTheSpeaker() {
        Instrumentation.ActivityMonitor monitor = instrumentation.addMonitor(SpeakActivity.class.getName(), null, false);
        tap(R.id.listen);
        Activity speaker = instrumentation.waitForMonitorWithTimeout(monitor, 10_000);
        assertNotNull("Listen did not start the speaker screen", speaker);
        // Time for the speech engine to answer; a crash here fails the run.
        SystemClock.sleep(3_000);
        speaker.finish();
        instrumentation.removeMonitor(monitor);
        waitFor("ja 0 false");
    }

    @Test
    public void largeWidgetsUseTheLargeLayout() {
        assertEquals(R.layout.widget, PhraseWidget.layoutFor(250, 250));
        assertEquals(R.layout.widget, PhraseWidget.layoutFor(700, 300));
        assertEquals(R.layout.widget_large, PhraseWidget.layoutFor(360, 360));
        assertEquals(R.layout.widget_large, PhraseWidget.layoutFor(700, 450));
    }

    @Test
    public void noPhraseIsCutOffAtTheSmallestSize() {
        assertNothingIsCut(250, 250);
    }

    /** The smallest size that gets the large text, and a size on a tablet. */
    @Test
    public void noPhraseIsCutOffInTheLargeLayout() {
        assertNothingIsCut(PhraseWidget.LARGE_DP, PhraseWidget.LARGE_DP);
        assertNothingIsCut(700, 450);
    }

    private void assertNothingIsCut(int widthDp, int heightDp) {
        List<String> cut = new ArrayList<>();
        instrumentation.runOnMainSync(() -> {
            Deck deck = DeckStore.load(context);
            for (int language = 0; language < 2; language++) {
                for (int i = 0; i < deck.size(); i++) {
                    deck.reveal();
                    View v = draw(deck, widthDp, heightDp);
                    for (int id : new int[]{R.id.phrase, R.id.reading, R.id.meaning, R.id.back, R.id.listen, R.id.main_action, R.id.switch_language}) {
                        TextView t = v.findViewById(id);
                        if (isCut(t)) cut.add(deck.lang() + " " + (i + 1) + ": " + context.getResources().getResourceEntryName(id) + " “" + t.getText() + "”");
                    }
                    deck.next();
                }
                deck.switchLanguage();
            }
        });
        assertTrue(widthDp + "x" + heightDp + ": " + cut.size() + " texts are cut off: " + cut, cut.isEmpty());
    }

    private static boolean isCut(TextView t) {
        Layout layout = t.getLayout();
        if (layout == null) return true;
        int lines = layout.getLineCount();
        int room = t.getHeight() - t.getCompoundPaddingTop() - t.getCompoundPaddingBottom();
        return layout.getLineEnd(Math.min(lines, t.getMaxLines()) - 1) < t.getText().length()
                || layout.getLineBottom(lines - 1) > room + 2
                || ((ViewGroup) t.getParent()).getHeight() < t.getBottom();
    }

    @Test
    public void pictures() {
        String mode = InstrumentationRegistry.getArguments().getString("mode", "light");
        for (String lang : new String[]{"ja", "zh"}) {
            Deck deck = DeckStore.load(context);
            if (!deck.lang().equals(lang)) deck.switchLanguage();
            DeckStore.save(context, deck);
            picture(mode + "-" + lang + "-1-phrase", 320, 280);
            deck.reveal();
            DeckStore.save(context, deck);
            picture(mode + "-" + lang + "-2-meaning", 320, 280);
            picture(mode + "-" + lang + "-3-smallest", 250, 250);
            picture(mode + "-" + lang + "-4-tablet", 700, 450);
        }
        instrumentation.runOnMainSync(() -> assertNotNull(activity.findViewById(R.id.add_widget)));
    }
}
