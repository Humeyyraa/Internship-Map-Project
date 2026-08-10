namespace MapApi.DTOs;

public class TransitRouteResultDto
{
    public bool Success { get; set; }

    public string Message { get; set; } = "";

    public int AlternativeIndex { get; set; }

    public double TotalDistanceMeters { get; set; }

    public double TotalDurationSeconds { get; set; }

    public double TotalWalkingDistanceMeters { get; set; }

    public double TotalWalkingDurationSeconds { get; set; }

    public double TotalBusDistanceMeters { get; set; }

    public double TotalBusDurationSeconds { get; set; }

    public double EstimatedWaitingSeconds { get; set; }

    public int TransferCount { get; set; }

    /*
     * Algoritmanın adayları karşılaştırırken
     * kullandığı maliyet puanı.
     *
     * Düşük puan daha iyi yolculuk anlamına gelir.
     */
    public double Score { get; set; }

    public int BoardingStopId { get; set; }

    public string BoardingStopName { get; set; } = "";

    public int AlightingStopId { get; set; }

    public string AlightingStopName { get; set; } = "";

    public int RouteId { get; set; }

    public string RouteName { get; set; } = "";

    public string RouteColor { get; set; } = "#7c3aed";

    public List<TransitRouteSegmentDto> Segments { get; set; } = new();
}