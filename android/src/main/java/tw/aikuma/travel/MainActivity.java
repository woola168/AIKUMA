package tw.aikuma.travel;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.io.InputStream;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

public final class MainActivity extends Activity {
    private static final int CANVAS = Color.rgb(253, 247, 240);
    private static final int SURFACE = Color.rgb(255, 253, 249);
    private static final int TOAST = Color.rgb(249, 229, 216);
    private static final int INK = Color.rgb(57, 38, 31);
    private static final int MUTED = Color.rgb(111, 84, 70);
    private static final int ACCENT = Color.rgb(130, 63, 42);
    private static final int BORDER = Color.rgb(235, 216, 203);
    private static final int MATCH = ViewGroup.LayoutParams.MATCH_PARENT;
    private static final int WRAP = ViewGroup.LayoutParams.WRAP_CONTENT;
    private static final Locale LANGUAGE = Locale.TRADITIONAL_CHINESE;
    private static final DateTimeFormatter SHORT_DATE = DateTimeFormatter.ofPattern("M/d", LANGUAGE);
    private static final DateTimeFormatter LONG_DATE = DateTimeFormatter.ofPattern("yyyy 年 M 月 d 日", LANGUAGE);

    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final Set<Integer> expandedStops = new HashSet<>();
    private LinearLayout toolbar;
    private ScrollView screen;
    private LinearLayout content;
    private Drawable mascot;
    private TravelApi api;
    private String server;
    private List<TravelApi.Trip> trips = Collections.emptyList();
    private List<TravelApi.Day> days = Collections.emptyList();
    private TravelApi.Trip selectedTrip;
    private LocalDate selectedDate;
    private int request;
    private boolean loading;
    private String error;

    @Override
    protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        server = getPreferences(MODE_PRIVATE).getString("server", TravelApi.DEFAULT_SERVER);
        api = new TravelApi(server);
        try (InputStream input = getAssets().open("kuma-head.png")) {
            mascot = Drawable.createFromStream(input, null);
        } catch (IOException ignored) {
            mascot = null;
        }
        createLayout();
        long restoreTrip = savedState == null ? -1 : savedState.getLong("trip", -1);
        String restoreDay = savedState == null ? null : savedState.getString("day");
        loadTrips(restoreTrip, restoreDay == null ? null : LocalDate.parse(restoreDay));
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (selectedTrip != null) out.putLong("trip", selectedTrip.id);
        if (selectedDate != null) out.putString("day", selectedDate.toString());
    }

    @Override
    public void onBackPressed() {
        if (selectedTrip == null) super.onBackPressed();
        else showTrips();
    }

    @Override
    protected void onDestroy() {
        request++;
        network.shutdownNow();
        super.onDestroy();
    }

    private void createLayout() {
        LinearLayout root = column();
        root.setBackgroundColor(CANVAS);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        toolbar = row();
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(14), 0, dp(14), 0);
        root.addView(toolbar, layout(MATCH, WRAP));
        screen = new ScrollView(this);
        screen.setFillViewport(true);
        root.addView(screen, new LinearLayout.LayoutParams(MATCH, 0, 1));
        content = column();
        content.setPadding(dp(16), dp(12), dp(16), dp(22));
        screen.addView(content, new ScrollView.LayoutParams(MATCH, WRAP));
        setContentView(root);
        root.requestApplyInsets();
    }

    private void showTrips() {
        request++;
        selectedTrip = null;
        selectedDate = null;
        days = Collections.emptyList();
        expandedStops.clear();
        loading = false;
        error = null;
        render(true);
    }

    private void loadTrips(long restoreTrip, LocalDate restoreDay) {
        TravelApi source = api;
        fetch(source::trips, results -> {
            trips = results;
            for (TravelApi.Trip trip : trips) {
                if (trip.id == restoreTrip) {
                    openTrip(trip, restoreDay);
                    return;
                }
            }
            render(false);
        });
    }

    private void openTrip(TravelApi.Trip trip, LocalDate preferredDate) {
        if (selectedTrip == null || selectedTrip.id != trip.id) days = Collections.emptyList();
        expandedStops.clear();
        selectedTrip = trip;
        selectedDate = preferredDate;
        TravelApi source = api;
        fetch(() -> source.itinerary(trip.id), result -> {
            days = result;
            TravelApi.Day current = currentDay();
            selectedDate = current == null ? null : current.date;
            render(true);
        });
    }

    private void reload() {
        if (selectedTrip == null) loadTrips(-1, null);
        else openTrip(selectedTrip, selectedDate);
    }

    private interface Read<T> {
        T execute() throws Exception;
    }

    private <T> void fetch(Read<T> work, Consumer<T> success) {
        int version = ++request;
        loading = true;
        error = null;
        render(false);
        network.execute(() -> {
            try {
                T result = work.execute();
                runOnUiThread(() -> {
                    if (request != version) return;
                    loading = false;
                    success.accept(result);
                });
            } catch (Exception failure) {
                runOnUiThread(() -> {
                    if (request != version) return;
                    loading = false;
                    if (failure instanceof TravelApi.ApiError) error = failure.getMessage();
                    else if (failure instanceof IOException) error = "無法連線。請確認網路和伺服器網址。";
                    else error = "伺服器回傳的行程格式無法讀取。";
                    render(false);
                });
            }
        });
    }

    private void showSettings() {
        LinearLayout fields = column();
        fields.setPadding(dp(24), dp(4), dp(24), 0);
        TextView label = text("伺服器網址", 14, MUTED, true);
        fields.addView(label);
        EditText address = new EditText(this);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setSingleLine();
        address.setText(server);
        address.setSelectAllOnFocus(true);
        address.setHint(TravelApi.DEFAULT_SERVER);
        address.setId(View.generateViewId());
        label.setLabelFor(address.getId());
        fields.addView(address, layout(MATCH, WRAP));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("連線設定").setView(fields)
                .setNegativeButton("取消", null).setPositiveButton("儲存", null).create();
        dialog.setOnShowListener(shown -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            try {
                String next = TravelApi.validateServer(address.getText().toString());
                dialog.dismiss();
                if (next.equals(server)) {
                    reload();
                    return;
                }
                server = next;
                api = new TravelApi(server);
                getPreferences(MODE_PRIVATE).edit().putString("server", server).apply();
                trips = Collections.emptyList();
                showTrips();
                loadTrips(-1, null);
            } catch (IllegalArgumentException invalid) {
                address.setError(invalid.getMessage());
            }
        }));
        dialog.show();
    }

    private void render(boolean toTop) {
        toolbar.removeAllViews();
        content.removeAllViews();
        if (selectedTrip != null) {
            Button back = button("‹", false, this::showTrips);
            back.setTextSize(26);
            back.setContentDescription("返回旅程列表");
            toolbar.addView(back, layout(dp(48), dp(48)));
        } else if (mascot != null) {
            ImageView bear = new ImageView(this);
            bear.setImageDrawable(mascot);
            bear.setScaleType(ImageView.ScaleType.FIT_CENTER);
            bear.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            bear.setPadding(dp(5), dp(5), dp(5), dp(5));
            bear.setBackground(rounded(TOAST, 12, 0));
            toolbar.addView(bear, layout(dp(40), dp(40)));
        }
        TextView brand = text(selectedTrip == null ? "AIKUMA 旅行" : "每日行程", 19, INK, true);
        LinearLayout.LayoutParams titleLayout = new LinearLayout.LayoutParams(0, WRAP, 1);
        titleLayout.setMarginStart(dp(10));
        titleLayout.setMarginEnd(dp(6));
        toolbar.addView(brand, titleLayout);
        Button refresh = button("更新", false, this::reload);
        refresh.setEnabled(!loading);
        toolbar.addView(refresh, layout(WRAP, WRAP));
        if (selectedTrip == null) {
            Button settings = button("設定", false, this::showSettings);
            LinearLayout.LayoutParams settingsLayout = layout(WRAP, WRAP);
            settingsLayout.setMarginStart(dp(4));
            toolbar.addView(settings, settingsLayout);
        }
        toolbar.setMinimumHeight(dp(60));

        if (selectedTrip == null) renderTrips();
        else renderItinerary();
        if (toTop) screen.post(() -> screen.scrollTo(0, 0));
    }

    private void renderTrips() {
        TextView heading = text("我的旅程", 29, INK, true);
        if (Build.VERSION.SDK_INT >= 28) heading.setAccessibilityHeading(true);
        content.addView(heading, withBottom(16));
        renderStatus();
        if (trips.isEmpty() && !loading && error == null) {
            showEmpty("還沒有旅程", "請在 AIKUMA 網站匯入旅程，再回來更新。");
        }
        for (TravelApi.Trip trip : trips) {
            LinearLayout card = row();
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setPadding(dp(16), dp(14), dp(12), dp(14));
            card.setBackground(clickable(SURFACE, 18, BORDER));
            card.setMinimumHeight(dp(76));
            card.setFocusable(true);
            card.setOnClickListener(view -> openTrip(trip, null));
            LinearLayout info = column();
            info.addView(text(trip.name, 20, INK, true));
            info.addView(text(dateRange(trip), 13, MUTED, false));
            card.addView(info, new LinearLayout.LayoutParams(0, WRAP, 1));
            TextView arrow = text("›", 25, ACCENT, true);
            arrow.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            arrow.setGravity(Gravity.CENTER);
            card.addView(arrow, layout(dp(34), WRAP));
            content.addView(card, withBottom(10));
        }
    }

    private void renderItinerary() {
        LinearLayout hero = panel(TOAST);
        TextView title = text(selectedTrip.name, 25, INK, true);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        hero.addView(title);
        hero.addView(text(dateRange(selectedTrip), 14, MUTED, false));
        content.addView(hero, withBottom(15));
        renderStatus();
        TravelApi.Day day = currentDay();
        if (day == null) {
            if (!loading && error == null) showEmpty("目前沒有每日行程", null);
            return;
        }

        HorizontalScrollView dates = new HorizontalScrollView(this);
        dates.setHorizontalScrollBarEnabled(false);
        dates.setContentDescription("選擇行程日期");
        LinearLayout strip = row();
        dates.addView(strip, new HorizontalScrollView.LayoutParams(WRAP, WRAP));
        Button activeDate = null;
        for (TravelApi.Day choice : days) {
            boolean active = choice.date.equals(day.date);
            String weekday = choice.date.getDayOfWeek().getDisplayName(TextStyle.SHORT, LANGUAGE);
            Button date = button(SHORT_DATE.format(choice.date) + "  " + weekday, active, () -> {
                if (choice.date.equals(selectedDate)) return;
                selectedDate = choice.date;
                expandedStops.clear();
                render(true);
            });
            date.setSelected(active);
            date.setContentDescription(LONG_DATE.format(choice.date) + " " + weekday);
            LinearLayout.LayoutParams dateLayout = layout(WRAP, WRAP);
            dateLayout.setMarginEnd(dp(8));
            strip.addView(date, dateLayout);
            if (active) activeDate = date;
        }
        content.addView(dates, withBottom(16));
        if (activeDate != null) {
            Button active = activeDate;
            dates.post(() -> dates.scrollTo(active.getLeft() - dp(12), 0));
        }
        String dayTitle = day.title.isEmpty() ? LONG_DATE.format(day.date) : day.title;
        TextView heading = text(dayTitle, 21, INK, true);
        if (Build.VERSION.SDK_INT >= 28) heading.setAccessibilityHeading(true);
        content.addView(heading, withBottom(10));
        if (day.stops.isEmpty()) showEmpty("這天還沒有安排", null);
        for (int index = 0; index < day.stops.size(); index++) {
            content.addView(stopCard(day.stops.get(index), index), withBottom(9));
        }
    }

    private View stopCard(TravelApi.Stop stop, int index) {
        LinearLayout card = column();
        card.setBackground(rounded(SURFACE, 18, BORDER));

        LinearLayout summary = row();
        summary.setGravity(Gravity.CENTER_VERTICAL);
        summary.setMinimumHeight(dp(68));
        summary.setPadding(dp(16), dp(12), dp(14), dp(12));
        summary.setBackground(clickable(SURFACE, 18, BORDER));
        summary.setFocusable(true);
        card.addView(summary, layout(MATCH, WRAP));

        String timeText = stop.time.isEmpty() ? "未定時間" : stop.time;
        String place = stop.place.isEmpty() ? "未提供景點名稱" : stop.place;
        LinearLayout labels = column();
        labels.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        summary.addView(labels, new LinearLayout.LayoutParams(0, WRAP, 1));
        TextView time = text(timeText, 13, ACCENT, true);
        time.setPadding(dp(8), dp(3), dp(8), dp(3));
        time.setBackground(rounded(TOAST, 7, 0));
        LinearLayout.LayoutParams badge = layout(WRAP, WRAP);
        badge.bottomMargin = dp(6);
        labels.addView(time, badge);
        labels.addView(text(place, 18, INK, true));
        TextView arrow = text("", 21, ACCENT, true);
        arrow.setGravity(Gravity.CENTER);
        arrow.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        summary.addView(arrow, layout(dp(34), WRAP));

        LinearLayout details = column();
        details.setPadding(dp(16), dp(10), dp(16), dp(12));
        if (!stop.description.isEmpty()) details.addView(text(stop.description, 15, INK, false), withBottom(6));
        if (!stop.transport.isEmpty()) {
            details.addView(text("交通 · " + stop.transport, 14, MUTED, false), withBottom(4));
        }
        Uri link = readLink(stop.link);
        if (link != null) details.addView(button("開啟景點連結", false, () -> openLink(link)), layout(WRAP, WRAP));
        if (details.getChildCount() == 0) details.addView(text("這筆行程沒有補充資訊。", 14, MUTED, false));
        card.addView(details, layout(MATCH, WRAP));

        Runnable syncExpansion = () -> {
            boolean expanded = expandedStops.contains(index);
            details.setVisibility(expanded ? View.VISIBLE : View.GONE);
            arrow.setText(expanded ? "⌃" : "⌄");
            summary.setContentDescription((expanded ? "收合 " : "展開 ") + place + "，" + timeText);
        };
        summary.setOnClickListener(view -> {
            if (!expandedStops.remove(index)) expandedStops.add(index);
            syncExpansion.run();
        });
        syncExpansion.run();
        return card;
    }

    private Uri readLink(String value) {
        if (value.isEmpty()) return null;
        Uri link = Uri.parse(value);
        String scheme = link.getScheme();
        String host = link.getHost();
        boolean web = "https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme);
        return web && host != null && !host.isEmpty() && link.getUserInfo() == null ? link : null;
    }

    private void openLink(Uri link) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, link).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException unavailable) {
            Toast.makeText(this, "找不到可開啟連結的瀏覽器。", Toast.LENGTH_SHORT).show();
        }
    }

    private TravelApi.Day currentDay() {
        if (days.isEmpty()) return null;
        for (TravelApi.Day day : days) {
            if (day.date.equals(selectedDate)) return day;
        }
        return days.get(0);
    }

    private void renderStatus() {
        if (loading) {
            ProgressBar spinner = new ProgressBar(this);
            spinner.setIndeterminateTintList(ColorStateList.valueOf(ACCENT));
            spinner.setContentDescription("載入中");
            LinearLayout.LayoutParams size = layout(dp(28), dp(28));
            size.gravity = Gravity.CENTER_HORIZONTAL;
            size.bottomMargin = dp(12);
            content.addView(spinner, size);
        }
        if (error != null) {
            LinearLayout status = panel(SURFACE);
            status.addView(text(error, 15, INK, false));
            status.addView(button("重試", true, this::reload), layout(WRAP, WRAP));
            content.addView(status, withBottom(14));
        }
    }

    private void showEmpty(String title, String message) {
        LinearLayout empty = panel(SURFACE);
        empty.addView(text(title, 18, INK, true));
        if (message != null) empty.addView(text(message, 15, MUTED, false));
        content.addView(empty, withBottom(12));
    }

    private String dateRange(TravelApi.Trip trip) {
        return trip.start.equals(trip.end) ? LONG_DATE.format(trip.start)
                : trip.start + " ～ " + trip.end;
    }

    private LinearLayout panel(int color) {
        LinearLayout panel = column();
        panel.setPadding(dp(16), dp(14), dp(16), dp(14));
        panel.setBackground(rounded(color, 18, BORDER));
        return panel;
    }

    private LinearLayout column() {
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        return view;
    }

    private LinearLayout row() {
        return new LinearLayout(this);
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView text = new TextView(this);
        text.setText(value);
        text.setTextSize(size);
        text.setTextColor(color);
        if (bold) text.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return text;
    }

    private Button button(String label, boolean solid, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextSize(14);
        button.setTextColor(solid ? Color.WHITE : ACCENT);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setMinWidth(dp(48));
        button.setMinHeight(dp(48));
        button.setMinimumWidth(dp(48));
        button.setMinimumHeight(dp(48));
        button.setPadding(dp(8), dp(4), dp(8), dp(4));
        button.setBackgroundTintList(null);
        button.setBackground(clickable(solid ? ACCENT : SURFACE, 12, solid ? 0 : BORDER));
        button.setOnClickListener(view -> action.run());
        return button;
    }

    private RippleDrawable clickable(int color, int corners, int stroke) {
        return new RippleDrawable(ColorStateList.valueOf(0x22823f2a), rounded(color, corners, stroke), null);
    }

    private GradientDrawable rounded(int color, int corners, int stroke) {
        GradientDrawable background = new GradientDrawable();
        background.setColor(color);
        background.setCornerRadius(dp(corners));
        if (stroke != 0) background.setStroke(dp(1), stroke);
        return background;
    }

    private LinearLayout.LayoutParams withBottom(int margin) {
        LinearLayout.LayoutParams params = layout(MATCH, WRAP);
        params.bottomMargin = dp(margin);
        return params;
    }

    private LinearLayout.LayoutParams layout(int width, int height) {
        return new LinearLayout.LayoutParams(width, height);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
