package io.github.angs0003.languagesteps;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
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
import android.widget.GridView;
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
import java.util.function.BooleanSupplier;

/**
 * Runs on an emulator. The app is its own home screen here: it places the real widget, so the system fills the list, and it taps the real buttons and rows.
 * Before the run: adb shell appwidget grantbind --package io.github.angs0003.languagesteps
 */
@RunWith(AndroidJUnit4.class)
public class WidgetTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private Context context;
    private Activity activity;
    private AppWidgetHost host;
    private AppWidgetHostView widget;
    private FrameLayout frame;

    @Before
    public void start() {
        context = instrumentation.getTargetContext();
        context.getSharedPreferences(DeckStore.PREFS, Context.MODE_PRIVATE).edit().clear().commit();
        activity = instrumentation.startActivitySync(new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    @After
    public void stop() {
        if (host != null) instrumentation.runOnMainSync(() -> {
            host.stopListening();
            host.deleteHost();
        });
        activity.finish();
    }

    private int px(int dp) {
        return Math.round(dp * context.getResources().getDisplayMetrics().density);
    }

    /** Places the widget with a size in dp and waits for its rows. */
    private void place(int widthDp, int heightDp) {
        instrumentation.runOnMainSync(() -> {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            host = new AppWidgetHost(context, 1);
            int id = host.allocateAppWidgetId();
            assertTrue("The test may not place widgets", manager.bindAppWidgetIdIfAllowed(id, new ComponentName(context, PhraseWidget.class)));
            host.startListening();
            widget = host.createView(activity, id, manager.getAppWidgetInfo(id));
            widget.setPadding(0, 0, 0, 0);
            frame = new FrameLayout(activity);
            frame.addView(widget, new FrameLayout.LayoutParams(px(widthDp), px(heightDp)));
            activity.setContentView(frame);
        });
        resize(widthDp, heightDp);
    }

    private void resize(int widthDp, int heightDp) {
        instrumentation.runOnMainSync(() -> {
            widget.setLayoutParams(new FrameLayout.LayoutParams(px(widthDp), px(heightDp)));
            widget.updateAppWidgetSize(null, widthDp, heightDp, widthDp, heightDp);
            PhraseWidget.updateAll(context, false);
        });
        until("the widget has its size and its rows", () -> {
            GridView list = widget.findViewById(R.id.lines);
            return list != null && widget.getWidth() == px(widthDp) && list.getChildCount() > 0
                    && (list.getChildAt(0).findViewById(R.id.cell2) != null) == (widthDp >= PhraseWidget.WIDE_DP);
        });
    }

    private void until(String what, BooleanSupplier condition) {
        long end = SystemClock.uptimeMillis() + 15_000;
        boolean[] ok = {false};
        while (!ok[0] && SystemClock.uptimeMillis() < end) {
            SystemClock.sleep(100);
            instrumentation.runOnMainSync(() -> ok[0] = condition.getAsBoolean());
        }
        assertTrue("Waited for: " + what, ok[0]);
        SystemClock.sleep(300);
    }

    private String text(int id) {
        TextView v = widget.findViewById(id);
        return v == null ? "" : v.getText().toString();
    }

    private String row(int position, int id) {
        GridView list = widget.findViewById(R.id.lines);
        View row = list == null ? null : list.getChildAt(position);
        return row == null ? "" : ((TextView) row.findViewById(id)).getText().toString();
    }

    private void tap(int id) {
        instrumentation.runOnMainSync(() -> assertTrue(widget.findViewById(id).performClick()));
    }

    /** Taps a row and closes the speaker screen that opens. */
    private void tapRow(int position) {
        Instrumentation.ActivityMonitor monitor = instrumentation.addMonitor(SpeakActivity.class.getName(), null, false);
        instrumentation.runOnMainSync(() -> {
            GridView list = widget.findViewById(R.id.lines);
            // A home screen handles a tap on a row as a click on the list item.
            View row = list.getChildAt(position);
            assertTrue("The list did not take the tap", list.performItemClick(row, position, list.getItemIdAtPosition(position)));
        });
        Activity speaker = instrumentation.waitForMonitorWithTimeout(monitor, 10_000);
        assertNotNull("A tap on a line did not start the speaker screen", speaker);
        // Time for the speech engine to answer; a crash here fails the run.
        SystemClock.sleep(3_000);
        speaker.finish();
        instrumentation.removeMonitor(monitor);
    }

    @Test
    public void theButtonsAndRowsWork() {
        place(360, 320);
        Deck deck = DeckStore.load(context);
        assertTrue(text(R.id.title), text(R.id.title).startsWith("Chinese · Arrival · 1 of 8"));
        assertEquals(deck.lines().get(0).text, row(0, R.id.top));

        tap(R.id.next);
        until("the next situation", () -> text(R.id.title).contains("2 of 8"));
        tap(R.id.back);
        until("the first situation", () -> text(R.id.title).contains("1 of 8"));

        tap(R.id.test);
        String english = DeckStore.load(context).lines().get(0).english;
        until("Test shows the English only", () -> english.equals(row(0, R.id.top)));
        tapRow(0);
        String chinese = DeckStore.load(context).lines().get(0).text;
        until("the tapped line is shown", () -> chinese.equals(row(0, R.id.top)));
        tap(R.id.test);
        until("Test is off", () -> text(R.id.title).startsWith("Chinese"));

        tap(R.id.switch_language);
        until("Japanese", () -> text(R.id.title).startsWith("Japanese · Arrival"));
        tapRow(1);
    }

    @Test
    public void aWideWidgetShowsTwoLinesInARowAndBothCanBeTapped() {
        place(700, 420);
        Deck deck = DeckStore.load(context);
        assertEquals(deck.lines().get(0).text, row(0, R.id.top));
        assertEquals(deck.lines().get(1).text, row(0, R.id.top2));
        tap(R.id.test);
        String english = deck.lines().get(1).english;
        until("Test shows the English only", () -> english.equals(row(0, R.id.top2)));
        Instrumentation.ActivityMonitor monitor = instrumentation.addMonitor(SpeakActivity.class.getName(), null, false);
        instrumentation.runOnMainSync(() -> {
            GridView list = widget.findViewById(R.id.lines);
            assertTrue(list.getChildAt(0).findViewById(R.id.cell2).performClick());
        });
        Activity speaker = instrumentation.waitForMonitorWithTimeout(monitor, 10_000);
        assertNotNull("A tap on the second line did not start the speaker screen", speaker);
        String chinese = deck.lines().get(1).text;
        until("the second line is shown", () -> chinese.equals(row(0, R.id.top2)));
        speaker.finish();
        instrumentation.removeMonitor(monitor);
    }

    @Test
    public void talkOpensClaudeWithTheSituation() {
        Intent talk = PhraseWidget.talkIntent(context, DeckStore.load(context));
        assertEquals("claude.ai", talk.getData().getHost());
        String request = talk.getData().getQueryParameter("q");
        assertTrue(request, request.contains("Chinese") && request.contains("Arrival"));
    }

    @Test
    public void noButtonTextIsCutOffAtTheSmallestSize() {
        place(300, 180);
        List<String> cut = new ArrayList<>();
        for (int round = 0; round < 3; round++) {
            instrumentation.runOnMainSync(() -> {
                for (int id : new int[]{R.id.back, R.id.next, R.id.switch_language, R.id.test, R.id.talk}) {
                    TextView t = widget.findViewById(id);
                    Layout layout = t.getLayout();
                    if (layout == null || layout.getLineEnd(0) < t.getText().length() || t.getWidth() < px(44) || t.getHeight() < px(48)) {
                        cut.add("“" + t.getText() + "” " + t.getWidth() + "x" + t.getHeight());
                    }
                }
            });
            if (round == 0) {
                tap(R.id.test);
                until("Test", () -> text(R.id.title).startsWith("Test"));
            } else if (round == 1) {
                tap(R.id.switch_language);
                until("Japanese", () -> text(R.id.title).contains("Japanese"));
            }
        }
        assertTrue(cut.toString(), cut.isEmpty());
    }

    private void picture(String name, View view) {
        instrumentation.runOnMainSync(() -> {
            Bitmap bitmap = Bitmap.createBitmap(view.getWidth(), view.getHeight(), Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            canvas.drawColor(Color.rgb(70, 80, 100)); // stands for the wallpaper
            view.draw(canvas);
            File folder = new File(context.getFilesDir(), "screenshots");
            folder.mkdirs();
            try (FileOutputStream out = new FileOutputStream(new File(folder, name + ".png"))) {
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
            } catch (Exception e) {
                throw new AssertionError(e);
            }
        });
    }

    @Test
    public void pictures() {
        picture("app", ((ViewGroup) activity.findViewById(android.R.id.content)).getChildAt(0));
        place(360, 320);
        for (String lang : new String[]{"zh", "ja"}) {
            if (!DeckStore.load(context).lang().equals(lang)) tap(R.id.switch_language);
            until(lang, () -> text(R.id.title).contains(lang.equals("zh") ? "Chinese" : "Japanese"));
            // Eating: the third situation.
            // One tap, then wait: a tap takes effect a moment later.
            while (DeckStore.load(context).index() != 2) {
                int before = DeckStore.load(context).index();
                tap(R.id.next);
                until("the next situation", () -> DeckStore.load(context).index() != before);
            }
            until("Eating", () -> text(R.id.title).contains("3 of 8"));
            resize(360, 320);
            picture(lang + "-1-phone", widget);
            resize(360, 180);
            picture(lang + "-2-small", widget);
            resize(800, 420);
            picture(lang + "-3-tablet", widget);
            resize(360, 320);
            tap(R.id.test);
            until("Test", () -> text(R.id.title).startsWith("Test"));
            tapRow(0);
            picture(lang + "-4-test", widget);
            tap(R.id.test);
            until("Test is off", () -> !text(R.id.title).startsWith("Test"));
        }
    }
}
