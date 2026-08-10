using Microsoft.EntityFrameworkCore;
using MapApi.Models;
using TransportRoute = MapApi.Models.Route;

namespace MapApi.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }

        public DbSet<User> Users { get; set; }

        public DbSet<Role> Roles { get; set; }

        public DbSet<PointEntity> Points { get; set; }

        public DbSet<LineEntity> Lines { get; set; }

        public DbSet<PolygonEntity> Polygons { get; set; }

        public DbSet<UserRole> UserRoles { get; set; }

        public DbSet<Permission> Permissions { get; set; }

        public DbSet<RolePermission> RolePermissions { get; set; }

        public DbSet<UserPermission> UserPermissions { get; set; }

        public DbSet<GeoAuthority> GeoAuthorities { get; set; }

        public DbSet<Poi> Pois { get; set; }

        public DbSet<PoiCategory> PoiCategories { get; set; }

        public DbSet<PoiReview> PoiReviews { get; set; }

        public DbSet<PoiPhoto> PoiPhotos { get; set; }

        // Ulaşım modülü
        public DbSet<TransportRoute> Routes { get; set; }

        public DbSet<Stop> Stops { get; set; }
        public DbSet<VehicleSimulation> VehicleSimulations { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<PoiCategory>()
                .HasOne(pc => pc.ParentCategory)
                .WithMany(pc => pc.SubCategories)
                .HasForeignKey(pc => pc.ParentCategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Poi>()
                .HasOne(p => p.Category)
                .WithMany()
                .HasForeignKey(p => p.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Poi>()
                .HasOne(p => p.User)
                .WithMany()
                .HasForeignKey(p => p.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Poi>()
                .Property(p => p.Geometry)
                .HasColumnType("geometry(Point,4326)");

            modelBuilder.Entity<PoiReview>()
                .HasOne(r => r.Poi)
                .WithMany()
                .HasForeignKey(r => r.PoiId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<PoiReview>()
                .HasOne(r => r.User)
                .WithMany()
                .HasForeignKey(r => r.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<PoiReview>()
                .HasIndex(r => new
                {
                    r.PoiId,
                    r.UserId
                })
                .IsUnique();

            modelBuilder.Entity<PoiPhoto>()
                .HasOne(photo => photo.Poi)
                .WithMany(poi => poi.Photos)
                .HasForeignKey(photo => photo.PoiId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<PoiPhoto>()
                .HasOne(photo => photo.User)
                .WithMany(user => user.Photos)
                .HasForeignKey(photo => photo.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<PoiPhoto>()
                .HasIndex(photo => photo.PoiId);

            modelBuilder.Entity<PoiPhoto>()
                .HasIndex(photo => photo.UserId);

            // ---------------------------------------------------------
            // GÜZERGAH AYARLARI
            // ---------------------------------------------------------

            modelBuilder.Entity<TransportRoute>()
                .ToTable("Routes");

            modelBuilder.Entity<TransportRoute>()
                .HasKey(route => route.Id);

            modelBuilder.Entity<TransportRoute>()
                .Property(route => route.Name)
                .IsRequired()
                .HasMaxLength(150);

            modelBuilder.Entity<TransportRoute>()
                .Property(route => route.Color)
                .IsRequired()
                .HasMaxLength(20);

            modelBuilder.Entity<TransportRoute>()
    .Property(route => route.RouteWkt)
    .HasColumnType("text");

modelBuilder.Entity<TransportRoute>()
    .Property(route => route.DistanceMeters);

modelBuilder.Entity<TransportRoute>()
    .Property(route => route.DurationSeconds);

modelBuilder.Entity<TransportRoute>()
    .Property(route => route.RouteUpdatedDate);

            modelBuilder.Entity<TransportRoute>()
                .HasOne(route => route.User)
                .WithMany()
                .HasForeignKey(route => route.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<TransportRoute>()
                .HasIndex(route => route.Name);

            modelBuilder.Entity<TransportRoute>()
                .HasIndex(route => route.UserId);

            // ---------------------------------------------------------
            // DURAK AYARLARI
            // ---------------------------------------------------------

            modelBuilder.Entity<Stop>()
                .ToTable("Stops");

            modelBuilder.Entity<Stop>()
                .HasKey(stop => stop.Id);

            modelBuilder.Entity<Stop>()
                .Property(stop => stop.Name)
                .IsRequired()
                .HasMaxLength(150);

            modelBuilder.Entity<Stop>()
                .Property(stop => stop.Geometry)
                .HasColumnType("geometry(Point,4326)")
                .IsRequired();

            modelBuilder.Entity<Stop>()
                .HasOne(stop => stop.Route)
                .WithMany(route => route.Stops)
                .HasForeignKey(stop => stop.RouteId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Stop>()
                .HasOne(stop => stop.User)
                .WithMany()
                .HasForeignKey(stop => stop.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Stop>()
                .HasIndex(stop => stop.RouteId);

            modelBuilder.Entity<Stop>()
                .HasIndex(stop => stop.UserId);

            modelBuilder.Entity<Stop>()
                .HasIndex(stop => new
                {
                    stop.RouteId,
                    stop.OrderNumber
                });

            // ---------------------------------------------------------
// ARAÇ SİMÜLASYONU
// ---------------------------------------------------------

modelBuilder.Entity<VehicleSimulation>()
    .ToTable("VehicleSimulations");

modelBuilder.Entity<VehicleSimulation>()
    .HasKey(v => v.Id);

modelBuilder.Entity<VehicleSimulation>()
    .HasOne(v => v.Route)
    .WithMany()
    .HasForeignKey(v => v.RouteId)
    .OnDelete(DeleteBehavior.Restrict);

modelBuilder.Entity<VehicleSimulation>()
    .HasOne(v => v.StartedByUser)
    .WithMany()
    .HasForeignKey(v => v.StartedByUserId)
    .OnDelete(DeleteBehavior.Restrict);

modelBuilder.Entity<VehicleSimulation>()
    .HasIndex(v => v.RouteId);

modelBuilder.Entity<VehicleSimulation>()
    .HasIndex(v => v.IsRunning);
        }
    }
}