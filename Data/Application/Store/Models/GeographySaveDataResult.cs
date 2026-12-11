using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Application.Store.Models;

public sealed record GeographySaveDataResult(GeographySaveStatus Result, long? Id);
