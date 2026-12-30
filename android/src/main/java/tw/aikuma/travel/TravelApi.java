package tw.aikuma.travel;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

final class TravelApi {
    static final String DEFAULT_SERVER = "https://todo.arashi.myds.me:8443";
    private static final int MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
    private final String server;

    TravelApi(String server) {
        this.server = validateServer(server);
    }

    static String validateServer(String input) {
        String address = input.trim();
        try {
            URI uri = new URI(address);
            String host = uri.getHost();
            String scheme = uri.getScheme();
            if (host == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null
                    || uri.getRawFragment() != null || uri.getPort() > 65535) {
                throw new IllegalArgumentException("請輸入伺服器網址，例如 " + DEFAULT_SERVER);
            }
            boolean localTest = host.equalsIgnoreCase("localhost") || host.equals("127.0.0.1")
                    || host.equals("10.0.2.2");
            if (!"https".equalsIgnoreCase(scheme) && !(localTest && "http".equalsIgnoreCase(scheme))) {
                throw new IllegalArgumentException("請輸入以 https:// 開頭的伺服器網址。");
            }
            return address.replaceFirst("/+$", "");
        } catch (URISyntaxException error) {
            throw new IllegalArgumentException("伺服器網址格式不正確。");
        }
    }

    List<Trip> trips() throws IOException, JSONException {
        JSONArray rows = new JSONArray(get("/api/trips"));
        List<Trip> trips = new ArrayList<>(rows.length());
        for (int index = 0; index < rows.length(); index++) {
            JSONObject trip = rows.getJSONObject(index);
            trips.add(new Trip(trip.getLong("id"), trip.getString("name"),
                    LocalDate.parse(trip.getString("start_date")), LocalDate.parse(trip.getString("end_date"))));
        }
        return trips;
    }

    List<Day> itinerary(long tripId) throws IOException, JSONException {
        JSONArray rows = new JSONObject(get("/api/trips/" + tripId + "/itinerary")).getJSONArray("days");
        List<Day> days = new ArrayList<>(rows.length());
        for (int index = 0; index < rows.length(); index++) {
            JSONObject day = rows.getJSONObject(index);
            JSONArray entries = day.getJSONArray("items");
            List<Stop> stops = new ArrayList<>(entries.length());
            for (int position = 0; position < entries.length(); position++) {
                JSONObject stop = entries.getJSONObject(position);
                stops.add(new Stop(text(stop, "time"), text(stop, "place"), text(stop, "transport"),
                        text(stop, "description"), text(stop, "link")));
            }
            days.add(new Day(LocalDate.parse(day.getString("date")), text(day, "title"), stops));
        }
        return days;
    }

    private String get(String path) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) URI.create(server + path).toURL().openConnection();
        connection.setRequestMethod("GET");
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Accept", "application/json");
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(12000);
        try {
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) {
                String message;
                if (status == 404) message = "找不到旅程或行程 API，請確認 NAS 已更新。";
                else if (status >= 300 && status < 400) message = "伺服器要求轉址，請在設定填入最終網址。";
                else message = "伺服器回應 HTTP " + status + "，請稍後重試。";
                throw new ApiError(message);
            }
            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (output.size() + read > MAX_RESPONSE_BYTES) throw new ApiError("行程資料太大，無法載入。");
                    output.write(buffer, 0, read);
                }
                return new String(output.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            connection.disconnect();
        }
    }

    private static String text(JSONObject object, String field) throws JSONException {
        return object.isNull(field) ? "" : object.getString(field).trim();
    }

    static final class ApiError extends IOException {
        ApiError(String message) { super(message); }
    }

    static final class Trip {
        final long id;
        final String name;
        final LocalDate start;
        final LocalDate end;

        Trip(long id, String name, LocalDate start, LocalDate end) {
            this.id = id;
            this.name = name;
            this.start = start;
            this.end = end;
        }
    }

    static final class Day {
        final LocalDate date;
        final String title;
        final List<Stop> stops;

        Day(LocalDate date, String title, List<Stop> stops) {
            this.date = date;
            this.title = title;
            this.stops = stops;
        }
    }

    static final class Stop {
        final String time;
        final String place;
        final String transport;
        final String description;
        final String link;

        Stop(String time, String place, String transport, String description, String link) {
            this.time = time;
            this.place = place;
            this.transport = transport;
            this.description = description;
            this.link = link;
        }
    }
}
