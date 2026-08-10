namespace MapApi.Models
{
    public class Route
    {
        public int Id { get; set; }

        public string Name { get; set; } = "";

        public string Color { get; set; } = "#7c3aed";

        public int UserId { get; set; }

        public User? User { get; set; }

        /*
         * OSRM tarafından oluşturulan gerçek yol geometrisi.
         *
         * Örnek:
         * LINESTRING (29.01 41.02, 29.02 41.03, ...)
         */
        public string? RouteWkt { get; set; }

        /*
         * OSRM tarafından metre cinsinden dönen
         * toplam güzergah mesafesi.
         */
        public double? DistanceMeters { get; set; }

        /*
         * OSRM tarafından saniye cinsinden dönen
         * tahmini güzergah süresi.
         */
        public double? DurationSeconds { get; set; }

        /*
         * Rotanın OSRM kullanılarak en son
         * oluşturulduğu veya güncellendiği tarih.
         */
        public DateTime? RouteUpdatedDate { get; set; }

        public bool IsActive { get; set; } = true;

        public bool IsDeleted { get; set; } = false;

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        public DateTime? ModifiedDate { get; set; }

        public int? ModifiedUserId { get; set; }
        public int DailyTripCount { get; set; }

        public ICollection<Stop> Stops { get; set; } =
            new List<Stop>();
    }
}