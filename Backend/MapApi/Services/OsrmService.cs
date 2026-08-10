using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using NetTopologySuite.Geometries;

namespace MapApi.Services;

public class OsrmService : IOsrmService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<OsrmService> _logger;

    public OsrmService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<OsrmService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task<OsrmRouteResult> CreateRouteAsync(
        IReadOnlyList<Point> stops)
    {
        if (stops == null)
        {
            throw new Exception(
                "Rota oluşturulacak durak listesi gönderilmedi.");
        }

        if (stops.Count < 2)
        {
            throw new Exception(
                "Rota oluşturmak için en az iki durak gereklidir.");
        }

        ValidateStops(stops);

        var baseUrl = GetBaseUrl();
        var profile = GetProfile();
        var coordinates = CreateCoordinatesParameter(stops);

        var requestUrl =
            $"{baseUrl}/route/v1/{profile}/{coordinates}" +
            "?overview=full" +
            "&geometries=geojson" +
            "&steps=false" +
            "&alternatives=false";

        try
        {
            using var response = await _httpClient.GetAsync(
                requestUrl
            );

            if (!response.IsSuccessStatusCode)
            {
                var errorContent =
                    await response.Content.ReadAsStringAsync();

                _logger.LogError(
                    "OSRM isteği başarısız oldu. StatusCode: {StatusCode}, Response: {Response}",
                    response.StatusCode,
                    errorContent
                );

                throw new Exception(
                    "OSRM servisine rota isteği gönderilemedi.");
            }

            var osrmResponse =
                await response.Content.ReadFromJsonAsync<
                    OsrmApiResponse
                >();

            if (osrmResponse == null)
            {
                throw new Exception(
                    "OSRM servisinden boş cevap alındı.");
            }

            if (!string.Equals(
                    osrmResponse.Code,
                    "Ok",
                    StringComparison.OrdinalIgnoreCase))
            {
                var message =
                    string.IsNullOrWhiteSpace(
                        osrmResponse.Message)
                        ? "OSRM rota oluşturamadı."
                        : osrmResponse.Message;

                throw new Exception(message);
            }

            var route = osrmResponse.Routes?
                .FirstOrDefault();

            if (route == null)
            {
                throw new Exception(
                    "OSRM servisinden rota sonucu alınamadı.");
            }

            if (route.Geometry == null)
            {
                throw new Exception(
                    "OSRM rota geometrisi göndermedi.");
            }

            var lineString =
                CreateLineString(route.Geometry);

            return new OsrmRouteResult
            {
                Geometry = lineString,
                DistanceMeters = route.Distance,
                DurationSeconds = route.Duration
            };
        }
        catch (HttpRequestException ex)
        {
            _logger.LogError(
                ex,
                "OSRM servisine bağlantı kurulamadı."
            );

            throw new Exception(
                "OSRM servisine bağlantı kurulamadı. Docker üzerindeki OSRM servisinin çalıştığından emin olun.");
        }
        catch (TaskCanceledException ex)
        {
            _logger.LogError(
                ex,
                "OSRM isteği zaman aşımına uğradı."
            );

            throw new Exception(
                "OSRM rota isteği zaman aşımına uğradı.");
        }
        catch (JsonException ex)
        {
            _logger.LogError(
                ex,
                "OSRM cevabı okunamadı."
            );

            throw new Exception(
                "OSRM servisinden gelen cevap geçerli formatta değil.");
        }
    }

    // Yeni Rota Planla özelliği için alternatif rotalar
    public async Task<List<OsrmRouteResult>> CreateAlternativeRoutesAsync(
        IReadOnlyList<Point> stops)
    {
        if (stops == null)
        {
            throw new Exception(
                "Rota oluşturulacak durak listesi gönderilmedi.");
        }

        if (stops.Count < 2)
        {
            throw new Exception(
                "Rota oluşturmak için en az iki durak gereklidir.");
        }

        ValidateStops(stops);

        var baseUrl = GetBaseUrl();
        var profile = GetProfile();
        var coordinates = CreateCoordinatesParameter(stops);

        var requestUrl =
            $"{baseUrl}/route/v1/{profile}/{coordinates}" +
            "?overview=full" +
            "&geometries=geojson" +
            "&steps=false" +
            "&alternatives=3";

        try
        {
            using var response =
                await _httpClient.GetAsync(requestUrl);

            if (!response.IsSuccessStatusCode)
            {
                var errorContent =
                    await response.Content.ReadAsStringAsync();

                _logger.LogError(
                    "OSRM alternatif rota isteği başarısız oldu. StatusCode: {StatusCode}, Response: {Response}",
                    response.StatusCode,
                    errorContent
                );

                throw new Exception(
                    "OSRM servisine alternatif rota isteği gönderilemedi.");
            }

            var osrmResponse =
                await response.Content.ReadFromJsonAsync<
                    OsrmApiResponse
                >();

            if (osrmResponse == null)
            {
                throw new Exception(
                    "OSRM servisinden boş cevap alındı.");
            }

            if (!string.Equals(
                    osrmResponse.Code,
                    "Ok",
                    StringComparison.OrdinalIgnoreCase))
            {
                var message =
                    string.IsNullOrWhiteSpace(
                        osrmResponse.Message)
                        ? "OSRM alternatif rota oluşturamadı."
                        : osrmResponse.Message;

                throw new Exception(message);
            }

            if (osrmResponse.Routes == null ||
                osrmResponse.Routes.Count == 0)
            {
                throw new Exception(
                    "OSRM servisinden alternatif rota sonucu alınamadı.");
            }

            var results =
                new List<OsrmRouteResult>();

            foreach (var route in osrmResponse.Routes)
            {
                if (route.Geometry == null)
                {
                    continue;
                }

                var lineString =
                    CreateLineString(route.Geometry);

                results.Add(
                    new OsrmRouteResult
                    {
                        Geometry = lineString,
                        DistanceMeters = route.Distance,
                        DurationSeconds = route.Duration
                    }
                );
            }

            if (results.Count == 0)
            {
                throw new Exception(
                    "OSRM alternatif rota geometrisi göndermedi.");
            }

            return results;
        }
        catch (HttpRequestException ex)
        {
            _logger.LogError(
                ex,
                "OSRM alternatif rota servisine bağlantı kurulamadı."
            );

            throw new Exception(
                "OSRM servisine bağlantı kurulamadı. Docker üzerindeki OSRM servisinin çalıştığından emin olun.");
        }
        catch (TaskCanceledException ex)
        {
            _logger.LogError(
                ex,
                "OSRM alternatif rota isteği zaman aşımına uğradı."
            );

            throw new Exception(
                "OSRM alternatif rota isteği zaman aşımına uğradı.");
        }
        catch (JsonException ex)
        {
            _logger.LogError(
                ex,
                "OSRM alternatif rota cevabı okunamadı."
            );

            throw new Exception(
                "OSRM servisinden gelen alternatif rota cevabı geçerli formatta değil.");
        }
    }

    private string GetBaseUrl()
    {
        var baseUrl =
            _configuration["Osrm:BaseUrl"];

        if (string.IsNullOrWhiteSpace(baseUrl))
        {
            throw new Exception(
                "OSRM servis adresi appsettings.json dosyasında tanımlanmadı.");
        }

        return baseUrl.Trim().TrimEnd('/');
    }

    private string GetProfile()
    {
        var profile =
            _configuration["Osrm:Profile"];

        if (string.IsNullOrWhiteSpace(profile))
        {
            return "driving";
        }

        return profile.Trim();
    }

    private static string CreateCoordinatesParameter(
        IReadOnlyList<Point> stops)
    {
        return string.Join(
            ";",
            stops.Select(stop =>
                string.Format(
                    CultureInfo.InvariantCulture,
                    "{0},{1}",
                    stop.X,
                    stop.Y
                )
            )
        );
    }

    private static void ValidateStops(
        IReadOnlyList<Point> stops)
    {
        for (var index = 0;
             index < stops.Count;
             index++)
        {
            var stop = stops[index];

            if (stop == null)
            {
                throw new Exception(
                    $"{index + 1}. durak konumu bulunamadı.");
            }

            if (stop.IsEmpty)
            {
                throw new Exception(
                    $"{index + 1}. durak konumu boş.");
            }

            if (double.IsNaN(stop.X) ||
                double.IsNaN(stop.Y) ||
                double.IsInfinity(stop.X) ||
                double.IsInfinity(stop.Y))
            {
                throw new Exception(
                    $"{index + 1}. durak koordinatları geçersiz.");
            }

            if (stop.X < -180 ||
                stop.X > 180 ||
                stop.Y < -90 ||
                stop.Y > 90)
            {
                throw new Exception(
                    $"{index + 1}. durak koordinatları geçerli dünya koordinatlarının dışında.");
            }
        }
    }

    private static LineString CreateLineString(
        OsrmGeoJsonGeometry geometry)
    {
        if (!string.Equals(
                geometry.Type,
                "LineString",
                StringComparison.OrdinalIgnoreCase))
        {
            throw new Exception(
                "OSRM tarafından LineString dışında bir geometri döndürüldü.");
        }

        if (geometry.Coordinates == null ||
            geometry.Coordinates.Count < 2)
        {
            throw new Exception(
                "OSRM rota geometrisinde yeterli koordinat bulunmuyor.");
        }

        var coordinates = new List<Coordinate>();

        foreach (var coordinateArray
                 in geometry.Coordinates)
        {
            if (coordinateArray == null ||
                coordinateArray.Count < 2)
            {
                throw new Exception(
                    "OSRM rota geometrisinde geçersiz koordinat bulunuyor.");
            }

            var longitude = coordinateArray[0];
            var latitude = coordinateArray[1];

            if (longitude < -180 ||
                longitude > 180 ||
                latitude < -90 ||
                latitude > 90)
            {
                throw new Exception(
                    "OSRM rota geometrisinde geçersiz dünya koordinatı bulunuyor.");
            }

            coordinates.Add(
                new Coordinate(
                    longitude,
                    latitude
                )
            );
        }

        var geometryFactory =
            NetTopologySuite.NtsGeometryServices
                .Instance
                .CreateGeometryFactory(
                    srid: 4326
                );

        var lineString =
            geometryFactory.CreateLineString(
                coordinates.ToArray()
            );

        lineString.SRID = 4326;

        return lineString;
    }

    private sealed class OsrmApiResponse
    {
        [JsonPropertyName("code")]
        public string Code { get; set; } = "";

        [JsonPropertyName("message")]
        public string? Message { get; set; }

        [JsonPropertyName("routes")]
        public List<OsrmApiRoute>? Routes { get; set; }
    }

    private sealed class OsrmApiRoute
    {
        [JsonPropertyName("distance")]
        public double Distance { get; set; }

        [JsonPropertyName("duration")]
        public double Duration { get; set; }

        [JsonPropertyName("geometry")]
        public OsrmGeoJsonGeometry? Geometry { get; set; }
    }

    private sealed class OsrmGeoJsonGeometry
    {
        [JsonPropertyName("type")]
        public string Type { get; set; } = "";

        [JsonPropertyName("coordinates")]
        public List<List<double>>? Coordinates { get; set; }
    }
}