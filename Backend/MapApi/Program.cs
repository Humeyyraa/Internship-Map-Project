using System.Text;
using MapApi.Data;
using MapApi.Hubs;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();

/*
 * SignalR servislerini sisteme ekler.
 */
builder.Services.AddSignalR();
builder.Services.AddSingleton<
    MapApi.Services.IVehicleSimulationService,
    MapApi.Services.VehicleSimulationService
>();

builder.Services.AddScoped<MapApi.Services.JwtService>();

builder.Services.AddScoped<
    MapApi.Services.IGeometryService,
    MapApi.Services.GeometryService
>();

builder.Services.AddScoped<
    MapApi.Services.IPoiService,
    MapApi.Services.PoiService
>();

builder.Services.AddScoped<
    MapApi.Services.IRouteService,
    MapApi.Services.RouteService
>();

builder.Services.AddScoped<
    MapApi.Services.IStopService,
    MapApi.Services.StopService
>();

builder.Services.AddScoped<
    MapApi.Services.IPoiReviewService,
    MapApi.Services.PoiReviewService
>();

builder.Services.AddScoped<
    MapApi.Services.ILocationAnalysisService,
    MapApi.Services.LocationAnalysisService
>();

builder.Services.AddHttpClient<
    MapApi.Services.IOsrmService,
    MapApi.Services.OsrmService
>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(30);
    // Herkese açık OSRM sunucusu, kendini tanıtmayan (User-Agent'sız) istekleri reddediyor.
    client.DefaultRequestHeaders.UserAgent.ParseAdd("GeoCoordination/1.0 (+https://geo-coordination.vercel.app)");
});
builder.Services.AddScoped<
    MapApi.Services.ITransitRouteService,
    MapApi.Services.TransitRouteService
>();

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString(
            "DefaultConnection"
        ),
        npgsqlOptions =>
        {
            npgsqlOptions.UseNetTopologySuite();
        }
    )
);

builder.Services
    .AddAuthentication(
        JwtBearerDefaults.AuthenticationScheme
    )
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,

                ValidIssuer =
                    builder.Configuration["Jwt:Issuer"],

                ValidAudience =
                    builder.Configuration["Jwt:Audience"],

                IssuerSigningKey =
                    new SymmetricSecurityKey(
                        Encoding.UTF8.GetBytes(
                            builder.Configuration["Jwt:Key"]!
                        )
                    ),

                ClockSkew = TimeSpan.Zero
            };

        /*
         * SignalR JavaScript istemcisi WebSocket veya
         * Server-Sent Events kullanırken JWT token,
         * access_token query parametresiyle gelebilir.
         *
         * Bu kontrol yalnızca araç simülasyonu hub yolu
         * için çalışır. Diğer API endpoint'lerini etkilemez.
         */
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken =
                    context.Request.Query["access_token"];

                var requestPath =
                    context.HttpContext.Request.Path;

                if (!string.IsNullOrWhiteSpace(accessToken) &&
                    requestPath.StartsWithSegments(
                        "/hubs/vehicle-simulation"
                    ))
                {
                    context.Token = accessToken;
                }

                return Task.CompletedTask;
            }
        };
    });

/*
 * "AdminOnly": Yönetim işlemleri (kullanıcı, rol, yetki, coğrafi yetki)
 * sadece kullanıcı adı "admin" olan hesaba açıktır.
 * Frontend'deki Yönetim butonu da aynı kuralı kullanır.
 */
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("AdminOnly", policy =>
        policy
            .RequireAuthenticatedUser()
            .RequireClaim(System.Security.Claims.ClaimTypes.Name, "admin"));
});

/*
 * İzin verilen frontend adresleri.
 * Yerelde Vite adresi kullanılır; canlıda Render'daki
 * Cors__AllowedOrigins ayarına Vercel adresi yazılır
 * (birden fazla adres virgülle ayrılır).
 */
var allowedOrigins = new List<string>
{
    "http://localhost:5173",
    "https://localhost:5173"
};

var extraOrigins = builder.Configuration["Cors:AllowedOrigins"];
if (!string.IsNullOrWhiteSpace(extraOrigins))
{
    allowedOrigins.AddRange(
        extraOrigins.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    );
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReact", policy =>
    {
        policy
            /*
             * React uygulamasının çalıştığı adres.
             * Vite farklı portta çalışıyorsa burayı
             * kullandığın frontend adresine göre değiştir.
             */
            .WithOrigins(allowedOrigins.ToArray())
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc(
        "v1",
        new OpenApiInfo
        {
            Title = "MapApi",
            Version = "v1"
        }
    );

    options.AddSecurityDefinition(
        "Bearer",
        new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "JWT token değerini giriniz."
        }
    );

    options.AddSecurityRequirement(
        new OpenApiSecurityRequirement
        {
            {
                new OpenApiSecurityScheme
                {
                    Reference =
                        new OpenApiReference
                        {
                            Type =
                                ReferenceType.SecurityScheme,
                            Id = "Bearer"
                        }
                },
                Array.Empty<string>()
            }
        }
    );
});

var app = builder.Build();

/*
 * Fotoğrafların kaydedileceği fiziksel klasör:
 *
 * Backend/MapApi/wwwroot/uploads
 */
var uploadsPath = Path.Combine(
    app.Environment.ContentRootPath,
    "wwwroot",
    "uploads"
);

/*
 * Klasör yoksa otomatik oluşturulur.
 */
Directory.CreateDirectory(uploadsPath);

app.UseSwagger();
app.UseSwaggerUI();

/*
 * CORS, authentication ve endpoint eşleşmelerinden
 * önce çalışmalıdır.
 */
app.UseCors("AllowReact");

/*
 * wwwroot klasöründeki normal statik dosyaları yayınlar.
 */
app.UseStaticFiles();

/*
 * wwwroot/uploads klasörünü açıkça /uploads URL'iyle yayınlar.
 *
 * Örnek fiziksel dosya:
 * wwwroot/uploads/pois/resim.jpg
 *
 * Tarayıcı adresi:
 * http://localhost:5165/uploads/pois/resim.jpg
 */
app.UseStaticFiles(
    new StaticFileOptions
    {
        FileProvider =
            new PhysicalFileProvider(uploadsPath),

        RequestPath = "/uploads"
    }
);

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

/*
 * SignalR araç simülasyonu bağlantı adresi:
 *
 * http://localhost:5165/hubs/vehicle-simulation
 *
 * Backend portun 5075 ise:
 *
 * http://localhost:5075/hubs/vehicle-simulation
 */
app.MapHub<VehicleSimulationHub>(
    "/hubs/vehicle-simulation"
);

app.Run();