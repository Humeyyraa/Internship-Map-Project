namespace MapApi.Models
{
    public class VehicleSimulation
    {
        public int Id { get; set; }

        /*
         * Simülasyonun çalıştığı güzergah.
         */
        public int RouteId { get; set; }

        public Route? Route { get; set; }

        /*
         * Simülasyonu başlatan Admin veya Operatör.
         */
        public int StartedByUserId { get; set; }

        public User? StartedByUser { get; set; }

        /*
         * Araç simülasyonu hâlâ devam ediyor mu?
         */
        public bool IsRunning { get; set; } = false;

        /*
         * Araç güzergahın yüzde kaçını tamamladı?
         *
         * 0   = başlangıç
         * 50  = güzergahın yarısı
         * 100 = son durak
         */
        public double ProgressPercent { get; set; } = 0;

        /*
         * Aracın anlık boylam bilgisi.
         */
        public double CurrentLongitude { get; set; }

        /*
         * Aracın anlık enlem bilgisi.
         */
        public double CurrentLatitude { get; set; }

        /*
         * RouteWkt içerisindeki hangi koordinatta
         * olduğumuzu tutar.
         */
        public int CurrentCoordinateIndex { get; set; } = 0;

        /*
         * Güzergah geometrisindeki toplam koordinat sayısı.
         */
        public int TotalCoordinateCount { get; set; } = 0;

        public DateTime StartedDate { get; set; } =
            DateTime.UtcNow;

        public DateTime? FinishedDate { get; set; }

        public DateTime? LastUpdatedDate { get; set; }

        public bool IsActive { get; set; } = true;

        public bool IsDeleted { get; set; } = false;
    }
}